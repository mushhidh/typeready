'use server';

import { createHash } from 'node:crypto';
import { notFound } from 'next/navigation';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { parseQuestionFile, validateImportRows, type ImportQuestion } from '../../../lib/bank-tabular';
import { reservedQuestionSources } from '../../../lib/imported-questions';
import type { ImportState } from './state';
import type { Prisma } from '../../../generated/prisma/client';

class ImportRowError extends Error {}

const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');

export async function reviewImport(previous: ImportState, form: FormData): Promise<ImportState> {
  if (!await isLocalEditor()) notFound();
  const file = form.get('file');
  const source = String(form.get('source') ?? '').trim();
  const fallbackSystem = String(form.get('system') ?? '').trim();
  if (!(file instanceof File) || file.size < 1 || file.size > 20 * 1024 * 1024 || !source || source.length > 140) {
    return { message: 'Enter a question bank name and choose a nonempty import file up to 20 MB.' };
  }
  if (reservedQuestionSources.some((name) => normalize(name) === normalize(source))) return { message: 'Choose a different question bank name. This name is reserved by TypeReady.' };
  const aircraft = await selectedAircraft();
  const db = database();
  try {
    const requested = form.get('duplicates');
    const policy = requested === 'first' || requested === 'last' ? requested : 'review';
    const parsed = await parseQuestionFile(file, aircraft.code, fallbackSystem);
    const variants = await db.aircraft_types.findMany();
    const manuals = parsed.some((item) => item.pdfPage) ? await db.technical_document_aircraft.findMany({
      where: { technical_documents: { archived_at: null } },
      select: { aircraft_id: true, document_id: true, technical_documents: {
        select: { title: true, original_filename: true, revision: true, page_count: true },
      } },
    }) : [];
    const mapQuestion = (item: ImportQuestion) => {
      if (item.concept && !item.subtopic) throw new ImportRowError('enter a Subtopic when supplying a Concept.');
      if (item.subtopic.length > 100 || item.concept.length > 100) throw new ImportRowError('subtopic and concept names must be 100 characters or fewer.');
      const seen = new Set<bigint>();
      const assignments = (item.variants.length ? item.variants : [aircraft.code]).map((key) => {
        const variant = variants.find((entry) => normalize(entry.code) === normalize(key) || normalize(entry.name) === normalize(key));
        if (!variant) throw new ImportRowError('unknown aircraft ' + key + '.');
        if (seen.has(variant.id)) throw new ImportRowError('duplicate aircraft assignment.');
        seen.add(variant.id);
        return { aircraft_id: variant.id };
      });
      if (item.pdfPage && !item.pdfFilename) throw new ImportRowError('enter the PDF filename next to the page number.');
      const links = item.pdfPage ? assignments.map((assignment) => {
        const candidates = manuals.filter((manual) => {
          const doc = manual.technical_documents;
          return manual.aircraft_id === assignment.aircraft_id
            && doc.original_filename.normalize('NFC').toLowerCase() === item.pdfFilename!.normalize('NFC').toLowerCase()
            && (!item.sourceRevision || normalize(doc.revision) === normalize(item.sourceRevision.replace(/^rev\.?\s*/i, '')));
        });
        if (!candidates.length) throw new ImportRowError('no active PDF named ' + item.pdfFilename + ' is assigned to the aircraft.');
        if (candidates.length > 1) throw new ImportRowError('more than one PDF matches ' + item.pdfFilename + '. Enter Source revision to identify the file.');
        const manual = candidates[0];
        if (item.pdfPage! > manual.technical_documents.page_count) throw new ImportRowError('PDF page ' + item.pdfPage + ' is outside the manual.');
        return manual;
      }) : [];
      const doc = links[0]?.technical_documents;
      const reference = item.reference || (doc ? doc.title + ' · Rev ' + doc.revision + ' · PDF page ' + item.pdfPage : '');
      return { item, assignments, links, reference };
    };
    const mappings = new Map<ImportQuestion, ReturnType<typeof mapQuestion>>();
    for (const item of parsed) {
      if (item.issue) continue;
      try {
        mappings.set(item, mapQuestion(item));
      } catch (error) {
        if (!(error instanceof ImportRowError)) throw error;
        item.issue = error.message;
      }
    }
    const { questions, duplicates: fileDuplicates, issues } = validateImportRows(parsed, policy);
    if (!questions.length) return { issues, message: 'No valid questions. Correct the records below and preview again.' };
    if (fileDuplicates.length && policy === 'review') return {
      message: 'Review the duplicate records below, then choose which occurrence to keep and preview again.',
      duplicates: fileDuplicates, issues,
    };
    const mapped = questions.map(item => mappings.get(item)!);
    const fingerprint = createHash('sha256').update(JSON.stringify([aircraft.code, source, policy, parsed,
      mapped.map(({ links }) => links.map((link) => String(link.document_id)))] )).digest('hex');
    const compare = async (client: Prisma.TransactionClient) => {
      const bank = await client.questions.findMany({ select: { source_bank: true, source_qid: true, prompt: true,
        question_applicability: { select: { aircraft_id: true } } } });
      const ids = new Set<string>();
      const prompts = new Set<string>();
      for (const row of bank) {
        if (row.source_bank === source && row.source_qid) ids.add(row.source_qid.toLowerCase());
        for (const entry of row.question_applicability) prompts.add(entry.aircraft_id + ':' + normalize(row.prompt));
      }
      return mapped.filter(({ item, assignments }) => ids.has(item.qid.toLowerCase())
        || assignments.some(entry => prompts.has(entry.aircraft_id + ':' + normalize(item.prompt))));
    };
    if (form.get('intent') !== (issues.length ? 'apply-valid' : 'apply') || previous.fingerprint !== fingerprint) {
      const duplicates = await compare(db);
      return { message: questions.length + ' valid records. ' + duplicates.length + ' potential duplicates will be skipped. New records enter as drafts. Missing systems, subtopics and concepts will be created on import.',
        fingerprint, issues, duplicates: fileDuplicates, sample: questions.slice(0, 8).map(({ qid, system, prompt }) => ({ qid, system, prompt })) };
    }
    const inserted = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('typeready-bank-import'))::text`;
      const skip = new Set((await compare(tx)).map(({ item }) => item.qid));
      const systems = new Map<string, bigint>();
      for (const system of await tx.subjects.findMany({ orderBy: { id: 'desc' } })) {
        systems.set(system.aircraft_id + ':' + normalize(system.name), system.id);
      }
      const subtopics = new Map<bigint, Map<string, bigint>>();
      const concepts = new Map<bigint, Map<string, bigint>>();
      type Classification = { aircraft_id: bigint; subject_id: bigint; subtopic_id: bigint | null; concept_id: bigint | null };
      const pending: (typeof mapped[number] & { classified: Classification[] })[] = [];
      for (const row of mapped) {
        const { item, assignments } = row;
        if (skip.has(item.qid)) continue;
        const classified = [];
        for (const { aircraft_id } of assignments) {
          const key = aircraft_id + ':' + normalize(item.system);
          let subject_id = systems.get(key);
          if (subject_id === undefined) {
            const system = { aircraft_id, name: item.system.trim() };
            const created = await tx.subjects.upsert({
              where: { aircraft_id_name: system }, create: system, update: {}, select: { id: true },
            });
            subject_id = created.id;
            systems.set(key, subject_id);
          }
          const assignment = { aircraft_id, subject_id };
          let subtopicId: bigint | null = null;
          let conceptId: bigint | null = null;
          if (item.subtopic) {
            let names = subtopics.get(assignment.subject_id);
            if (!names) {
              const existing = await tx.subject_subtopics.findMany({
                where: { subject_id: assignment.subject_id }, select: { name: true, id: true }, orderBy: { id: 'desc' },
              });
              names = new Map(existing.map(({ name, id }) => [normalize(name), id]));
              subtopics.set(assignment.subject_id, names);
            }
            const name = normalize(item.subtopic);
            subtopicId = names.get(name) ?? (await tx.subject_subtopics.upsert({
              where: { subject_id_name: { subject_id: assignment.subject_id, name: item.subtopic } },
              create: { subject_id: assignment.subject_id, name: item.subtopic }, update: {}, select: { id: true },
            })).id;
            names.set(name, subtopicId);
            if (item.concept) {
              let children = concepts.get(subtopicId);
              if (!children) {
                const existing = await tx.knowledge_concepts.findMany({
                  where: { subtopic_id: subtopicId }, select: { name: true, id: true }, orderBy: { id: 'desc' },
                });
                children = new Map(existing.map(({ name, id }) => [normalize(name), id]));
                concepts.set(subtopicId, children);
              }
              const name = normalize(item.concept);
              conceptId = children.get(name) ?? (await tx.knowledge_concepts.upsert({
                where: { subtopic_id_name: { subtopic_id: subtopicId, name: item.concept } },
                create: { subtopic_id: subtopicId, name: item.concept }, update: {}, select: { id: true },
              })).id;
              children.set(name, conceptId);
            }
          }
          classified.push({ ...assignment, subtopic_id: subtopicId, concept_id: conceptId });
        }
        pending.push({ ...row, classified });
      }
      for (let offset = 0; offset < pending.length; offset += 500) {
        const batch = pending.slice(offset, offset + 500);
        const created = await tx.questions.createManyAndReturn({ data: batch.map(({ item, classified, reference }) => ({
          subject_id: classified[0].subject_id, prompt: item.prompt, source_bank: source, source_qid: item.qid,
          explanation: item.explanation || null, source_reference: reference || null, question_type: item.type,
          difficulty: item.difficulty, revision_importance: item.importance,
        })), select: { id: true, source_qid: true } });
        const ids = new Map(created.map(row => [row.source_qid, row.id]));
        const options: Prisma.answer_optionsCreateManyInput[] = [];
        const extra: Prisma.question_applicabilityCreateManyInput[] = [];
        const references: Prisma.question_document_linksCreateManyInput[] = [];
        const primary = [];
        for (const { item, classified, links, reference } of batch) {
          const question_id = ids.get(item.qid)!;
          for (const option of item.options) options.push({ question_id, answer_text: option.text, is_correct: option.correct });
          if (classified[0].subtopic_id) primary.push({ question_id, ...classified[0] });
          for (const entry of classified.slice(1)) extra.push({ question_id, ...entry });
          if (item.pdfPage) for (const manual of links) references.push({
            question_id, aircraft_id: manual.aircraft_id, document_id: manual.document_id,
            pdf_page: item.pdfPage, kind: 'reference', reference_text: reference,
          });
        }
        await tx.answer_options.createMany({ data: options });
        // The database trigger creates the primary aircraft assignment on insert.
        if (primary.length) {
          const payload = JSON.stringify(primary, (_, value) => typeof value === 'bigint' ? String(value) : value);
          await tx.$executeRaw`
            UPDATE question_applicability a SET subtopic_id = p.subtopic_id, concept_id = p.concept_id
            FROM jsonb_to_recordset(${payload}::jsonb) AS p(question_id bigint, aircraft_id bigint, subtopic_id bigint, concept_id bigint)
            WHERE a.question_id = p.question_id AND a.aircraft_id = p.aircraft_id
          `;
        }
        if (extra.length) await tx.question_applicability.createMany({ data: extra });
        if (references.length) await tx.question_document_links.createMany({ data: references });
      }
      return pending.length;
    }, { timeout: 150000 });
    return { imported: inserted, issues, message: 'Imported ' + inserted + ' drafts. Skipped ' + (questions.length - inserted) + ' duplicates already in TypeReady and ' + fileDuplicates.length + ' duplicates in the file.' };
  } catch (error) {
    return { message: error instanceof Error && !('code' in error) ? error.message : 'The import could not be completed. Check your file and try again.' };
  }
}
