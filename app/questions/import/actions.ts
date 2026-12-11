'use server';

import { createHash } from 'node:crypto';
import { notFound } from 'next/navigation';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { parseQuestionFile, validateImportRows } from '../../../lib/bank-tabular';
import { reservedQuestionSources } from '../../../lib/imported-questions';
import type { ImportState } from './state';

const normalize = (value: string) => value.trim().toLowerCase().replace(/\s+/g, ' ');

export async function reviewImport(previous: ImportState, form: FormData): Promise<ImportState> {
  if (!await isLocalEditor()) notFound();
  const file = form.get('file');
  const source = String(form.get('source') ?? '').trim();
  const fallbackSystem = String(form.get('system') ?? '').trim();
  if (!(file instanceof File) || file.size < 1 || file.size > 850 * 1024 || !source || source.length > 140) {
    return { message: 'Enter a source name and choose an import file under 850 KB.' };
  }
  if (reservedQuestionSources.some((name) => normalize(name) === normalize(source))) return { message: 'Choose a different source name. This name is reserved by TypeReady.' };
  const aircraft = await selectedAircraft();
  const db = database();
  try {
    const requested = form.get('duplicates');
    const policy = requested === 'first' || requested === 'last' ? requested : 'review';
    const parsed = await parseQuestionFile(file, aircraft.code, fallbackSystem);
    const { questions, duplicates: fileDuplicates } = validateImportRows(parsed, policy);
    if (fileDuplicates.length && policy === 'review') return {
      message: 'Review the duplicate records below, then choose which occurrence to keep and preview again.',
      duplicates: fileDuplicates,
    };
    const variants = await db.aircraft_types.findMany({ include: { subjects: true } });
    const manuals = questions.some((item) => item.pdfPage) ? await db.technical_document_aircraft.findMany({
      where: { technical_documents: { archived_at: null } },
      select: { aircraft_id: true, document_id: true, technical_documents: {
        select: { title: true, original_filename: true, revision: true, page_count: true },
      } },
    }) : [];
    const mapped = questions.map((item) => {
      if (item.concept && !item.subtopic) throw Error(item.qid + ': enter a Subtopic when supplying a Concept.');
      if (item.subtopic.length > 100 || item.concept.length > 100) throw Error(item.qid + ': subtopic and concept names must be 100 characters or fewer.');
      const seen = new Set<bigint>();
      const assignments = (item.variants.length ? item.variants : [aircraft.code]).map((key) => {
        const variant = variants.find((entry) => normalize(entry.code) === normalize(key) || normalize(entry.name) === normalize(key));
        if (!variant) throw Error(item.qid + ': unknown aircraft ' + key + '.');
        if (seen.has(variant.id)) throw Error(item.qid + ': duplicate aircraft assignment.');
        seen.add(variant.id);
        const subject = variant.subjects.find((entry) => normalize(entry.name) === normalize(item.system));
        if (!subject) throw Error(item.qid + ': system ' + item.system + ' is unavailable for ' + variant.name + '.');
        return { aircraft_id: variant.id, subject_id: subject.id };
      });
      if (item.pdfPage && !item.pdfFilename) throw Error(item.qid + ': enter the PDF filename next to the page number.');
      const links = item.pdfPage ? assignments.map((assignment) => {
        const candidates = manuals.filter((manual) => {
          const doc = manual.technical_documents;
          return manual.aircraft_id === assignment.aircraft_id
            && doc.original_filename.normalize('NFC').toLowerCase() === item.pdfFilename!.normalize('NFC').toLowerCase()
            && (!item.sourceRevision || normalize(doc.revision) === normalize(item.sourceRevision.replace(/^rev\.?\s*/i, '')));
        });
        if (!candidates.length) throw Error(item.qid + ': no active PDF named ' + item.pdfFilename + ' is assigned to the aircraft.');
        if (candidates.length > 1) throw Error(item.qid + ': more than one PDF matches ' + item.pdfFilename + '. Enter Source revision to identify the file.');
        const manual = candidates[0];
        if (item.pdfPage! > manual.technical_documents.page_count) throw Error(item.qid + ': PDF page ' + item.pdfPage + ' is outside the manual.');
        return manual;
      }) : [];
      const doc = links[0]?.technical_documents;
      const reference = item.reference || (doc ? doc.title + ' · Rev ' + doc.revision + ' · PDF page ' + item.pdfPage : '');
      return { item, assignments, links, reference };
    });
    const fingerprint = createHash('sha256').update(JSON.stringify([aircraft.code, source, policy, parsed,
      mapped.map(({ links }) => links.map((link) => String(link.document_id)))] )).digest('hex');
    const compare = async () => {
      const bank = await db.questions.findMany({ select: { source_bank: true, source_qid: true, prompt: true,
        question_applicability: { select: { aircraft_id: true } } } });
      return mapped.filter(({ item, assignments }) => bank.some((existing) =>
        (existing.source_bank === source && existing.source_qid?.toLowerCase() === item.qid.toLowerCase())
        || (normalize(existing.prompt) === normalize(item.prompt) && assignments.some((assignment) =>
          existing.question_applicability.some((entry) => entry.aircraft_id === assignment.aircraft_id)))));
    };
    const duplicates = await compare();
    if (form.get('intent') !== 'apply' || previous.fingerprint !== fingerprint) {
      return { message: questions.length + ' valid records. ' + duplicates.length + ' potential duplicates will be skipped. New records enter as drafts. Missing subtopics and concepts will be created on import.',
        fingerprint, duplicates: fileDuplicates, sample: questions.slice(0, 8).map(({ qid, system, prompt }) => ({ qid, system, prompt })) };
    }
    const skip = new Set(duplicates.map(({ item }) => item.qid));
    const inserted = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('typeready-bank-import'))::text`;
      const subtopics = new Map<bigint, Map<string, bigint>>();
      const concepts = new Map<bigint, Map<string, bigint>>();
      let count = 0;
      for (const { item, assignments, links, reference } of mapped) {
        if (skip.has(item.qid)) continue;
        const existing = await tx.questions.findFirst({ where: { OR: [
          { source_bank: source, source_qid: { equals: item.qid, mode: 'insensitive' } },
          { prompt: { equals: item.prompt, mode: 'insensitive' }, question_applicability: {
            some: { aircraft_id: { in: assignments.map((entry) => entry.aircraft_id) } },
          } },
        ] }, select: { id: true } });
        if (existing) continue;
        const classified = [];
        for (const assignment of assignments) {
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
        const primary = classified[0];
        const created = await tx.questions.create({ data: {
          subject_id: primary.subject_id, prompt: item.prompt, source_bank: source, source_qid: item.qid,
          explanation: item.explanation || null, source_reference: reference || null, question_type: item.type,
          difficulty: item.difficulty, revision_importance: item.importance,
          answer_options: { create: item.options.map((option) => ({ answer_text: option.text, is_correct: option.correct })) },
        }, select: { id: true } });
        await tx.question_applicability.update({
          where: { question_id_aircraft_id: { question_id: created.id, aircraft_id: primary.aircraft_id } },
          data: { subtopic_id: primary.subtopic_id, concept_id: primary.concept_id },
        });
        if (classified.length > 1) await tx.question_applicability.createMany({ data: classified.slice(1)
          .map((entry) => ({ ...entry, question_id: created.id })) });
        if (item.pdfPage && links.length) await tx.question_document_links.createMany({ data: links.map((manual) => ({
          question_id: created.id, aircraft_id: manual.aircraft_id, document_id: manual.document_id,
          pdf_page: item.pdfPage!, kind: 'reference', reference_text: reference,
        })) });
        count++;
      }
      return count;
    }, { timeout: 45000 });
    return { imported: inserted, message: 'Imported ' + inserted + ' drafts. Skipped ' + (questions.length - inserted) + ' duplicates already in TypeReady and ' + fileDuplicates.length + ' duplicates in the file.' };
  } catch (error) {
    return { message: error instanceof Error && !('code' in error) ? error.message : 'The import could not be completed. Check your file and try again.' };
  }
}
