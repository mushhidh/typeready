'use server';

import { notFound, redirect } from 'next/navigation';
import { parseId } from '../../../../lib/atr';
import { database } from '../../../../lib/database';
import { isLocalEditor } from '../../../../lib/local-access';
import { validOptions } from '../../../../lib/question-bank';
import { questionContent, storedContent } from '../../../../lib/question-content';
import { resolveFocus } from '../../../../lib/study-focus';
import { pdfPages } from '../../../../lib/document-format';

export async function saveQuestionRevision(form: FormData) {
  const id = parseId(form.get('question'));
  if (!(await isLocalEditor()) || id === null) notFound();
  const current = await database().questions.findFirst({
    where: { id },
    include: { answer_options: { orderBy: { id: 'asc' } } },
  });
  if (!current) notFound();
  const base = `/questions/edit/${id}`;
  if (String(current.content_version) !== form.get('baseVersion')) redirect(`${base}?notice=stale`);
  const prompt = String(form.get('prompt') ?? '').trim();
  const explanation = String(form.get('explanation') ?? '').trim();
  const reference = String(form.get('reference') ?? '').trim();
  const correct = new Set(form.getAll('correct').map(String));
  const options = current.answer_options.map(({ id: optionId }) => ({
    id: String(optionId), text: String(form.get(`choice-${optionId}`) ?? '').trim(), correct: correct.has(String(optionId)),
  }));
  if (!prompt || prompt.length > 2000 || explanation.length > 6000 || reference.length > 2000 ||
      !validOptions(current.question_type, options)) redirect(`${base}?notice=invalid`);

  await database().question_versions.create({
    data: {
      question_id: id, status: 'draft',
      content: { prompt, explanation: explanation || null, reference: reference || null, options, type: current.question_type, knowledgeVersion: current.knowledge_version,
        baseVersion: current.content_version, reassess: form.get('reassess') === 'yes' },
    },
  });
  redirect(`${base}?notice=saved`);
}

export async function publishQuestionRevision(form: FormData) {
  const id = parseId(form.get('question'));
  const versionId = parseId(form.get('version'));
  if (!(await isLocalEditor()) || id === null || versionId === null || form.get('verified') !== 'yes') notFound();
  const outcome = await database().$transaction(async (tx) => {
    const rows = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT q.id FROM questions q WHERE q.id = ${id} FOR UPDATE OF q
    `;
    if (!rows.length) return 'missing';
    const version = await tx.question_versions.findFirst({ where: { id: versionId, question_id: id } });
    if (version?.status === 'published') return 'published';
    const content = storedContent(version?.content);
    const data = version?.content;
    if (version?.status !== 'in_review' || !content || !data || typeof data !== 'object' || !('baseVersion' in data)) return 'missing';
    const question = await tx.questions.findUniqueOrThrow({
      where: { id }, include: { answer_options: { orderBy: { id: 'asc' } } },
    });
    if (data.baseVersion !== question.content_version) return 'stale';

    const previous = questionContent(question);
    if (!validOptions(question.question_type, content.options)) return 'invalid';
    if (question.question_type === 'image') {
      const [image] = await tx.$queryRaw<{ exists: boolean }[]>`SELECT EXISTS (SELECT 1 FROM question_images WHERE question_id=${id})`;
      if (!image.exists) return 'invalid';
    }
    const reassess = ('reassess' in data && data.reassess === true) || content.options.some((option) =>
      previous.options.find((old) => old.id === option.id)?.correct !== option.correct);
    const knowledgeVersion = question.knowledge_version + Number(reassess);
    await tx.$executeRaw`
      UPDATE attempts SET feedback_snapshot = ${JSON.stringify(previous)}::jsonb
      WHERE question_id = ${id} AND feedback_snapshot IS NULL
    `;
    if (question.content_version === 0 && question.status === 'published') {
      await tx.question_versions.create({
        data: { question_id: id, status: 'published', content: previous, published_at: new Date() },
      });
    }
    await tx.questions.update({
      where: { id },
      data: {
        prompt: content.prompt, explanation: content.explanation, source_reference: content.reference,
        status: 'published', content_version: { increment: 1 }, knowledge_version: knowledgeVersion,
      },
    });
    for (const option of content.options) {
      await tx.answer_options.update({
        where: { question_id_id: { id: BigInt(option.id), question_id: id } },
        data: { answer_text: option.text, is_correct: option.correct },
      });
    }
    if (reassess) await tx.revision_state.deleteMany({ where: { question_id: id } });
    await tx.question_versions.update({ where: { id: versionId }, data: {
      status: 'published', published_at: new Date(), content: { ...content, knowledgeVersion },
    } });
    return 'published';
  });
  if (outcome === 'missing') notFound();
  redirect(`/questions/edit/${id}?notice=${outcome}`);
}

export async function saveApplicability(form: FormData) {
  const questionId = parseId(form.get('question'));
  const systemId = parseId(form.get('system'));
  if (!(await isLocalEditor()) || questionId === null || systemId === null) notFound();

  const outcome = await database().$transaction(async (tx) => {
    const [origin] = await tx.$queryRaw<{ aircraft_id: bigint }[]>`
      SELECT s.aircraft_id FROM questions q JOIN subjects s ON s.id = q.subject_id
      WHERE q.id = ${questionId} FOR UPDATE OF q
    `;
    const system = await tx.subjects.findUnique({ where: { id: systemId }, select: { aircraft_id: true } });
    if (!origin || origin.aircraft_id === null || !system || system.aircraft_id === null) return 'missing';
    if (origin.aircraft_id === system.aircraft_id) return 'original-system';
    if (form.get('intent') === 'remove') {
      await tx.question_applicability.deleteMany({ where: { question_id: questionId, subject_id: systemId } });
    } else if (form.get('intent') === 'assign') {
      const previous = await tx.question_applicability.findUnique({
        where: { question_id_aircraft_id: { question_id: questionId, aircraft_id: system.aircraft_id } },
        select: { subject_id: true },
      });
      await tx.question_applicability.upsert({
        where: { question_id_aircraft_id: { question_id: questionId, aircraft_id: system.aircraft_id } },
        create: { question_id: questionId, aircraft_id: system.aircraft_id, subject_id: systemId },
        update: previous?.subject_id === systemId ? {} : { subject_id: systemId, subtopic_id: null, concept_id: null },
      });
    } else {
      return 'invalid';
    }
    return 'applicability';
  });
  if (outcome === 'missing') notFound();
  redirect(`/questions/edit/${questionId}?notice=${outcome}`);
}

export async function saveQuestionTaxonomy(form: FormData) {
  const questionId = parseId(form.get('question'));
  const aircraftId = parseId(form.get('aircraft'));
  const subjectId = parseId(form.get('subject'));
  if (!(await isLocalEditor()) || questionId === null || aircraftId === null || subjectId === null) notFound();

  const raw = form.get('focus');
  const focus = raw === '' ? null : await resolveFocus(raw, subjectId);
  if (raw !== '' && !focus) redirect(`/questions/edit/${questionId}?notice=tag-invalid`);
  const changed = await database().question_applicability.updateMany({
    where: { question_id: questionId, aircraft_id: aircraftId, subject_id: subjectId },
    data: { subtopic_id: focus?.subtopicId ?? null, concept_id: focus?.conceptId ?? null },
  });
  redirect(`/questions/edit/${questionId}?notice=${changed.count ? 'tagged' : 'tag-invalid'}`);
}

export async function linkQuestionDocument(form: FormData) {
  const questionId = parseId(form.get('question'));
  const aircraftId = parseId(form.get('aircraft'));
  const documentId = parseId(form.get('document'));
  if (!(await isLocalEditor()) || questionId === null || aircraftId === null || documentId === null) notFound();
  const path = `/questions/edit/${questionId}`;
  const kind = form.get('kind');
  const label = String(form.get('label') ?? '').trim();
  if ((kind !== 'reference' && kind !== 'figure') || label.length > 120 || form.get('verified') !== 'yes') {
    redirect(`${path}?notice=document-invalid`);
  }

  const saved = await database().$transaction(async (tx) => {
    const [question] = await tx.$queryRaw<{ source_reference: string | null; content_version: number }[]>`
      SELECT source_reference, content_version FROM questions WHERE id = ${questionId} FOR UPDATE
    `;
    if (!question || String(question.content_version) !== form.get('version')) return false;
    const applicability = await tx.question_applicability.findUnique({
      where: { question_id_aircraft_id: { question_id: questionId, aircraft_id: aircraftId } },
      select: { question_id: true },
    });
    const document = await tx.technical_document_aircraft.findFirst({
      where: { document_id: documentId, aircraft_id: aircraftId, technical_documents: { archived_at: null } },
      select: { technical_documents: { select: { page_count: true } } },
    });
    if (!applicability || !document) return false;
    const pages = pdfPages(form.get('page'), document.technical_documents.page_count);
    if (!pages) return false;
    await tx.question_document_links.createMany({
      data: [{
        question_id: questionId, aircraft_id: aircraftId, document_id: documentId,
        pdf_page: pages[0], pdf_pages: pages.length > 1 ? pages.join(',') : null,
        kind, label, reference_text: question.source_reference ?? '',
      }],
      skipDuplicates: true,
    });
    return true;
  });
  redirect(`${path}?notice=${saved ? 'document-linked' : 'document-invalid'}`);
}

export async function removeQuestionDocument(form: FormData) {
  const questionId = parseId(form.get('question'));
  const linkId = parseId(form.get('link'));
  if (!(await isLocalEditor()) || questionId === null || linkId === null) notFound();
  await database().question_document_links.deleteMany({ where: { id: linkId, question_id: questionId } });
  redirect(`/questions/edit/${questionId}?notice=document-removed`);
}

export async function saveDifficulty(form: FormData) {
  const id = parseId(form.get('question'));
  if (id === null || !(await isLocalEditor())) notFound();
  const value = form.get('difficulty');
  if (typeof value !== 'string' || !/^([1-5])?$/.test(value)) notFound();
  const importance = Number(form.get('importance'));
  if (!Number.isInteger(importance) || importance < 1 || importance > 5) notFound();
  const updated = await database().questions.updateMany({
    where: { id },
    data: { difficulty: value ? Number(value) : null, revision_importance: importance },
  });
  if (!updated.count) notFound();
  redirect('/questions/edit/' + id + '?notice=difficulty');
}

export async function submitQuestionReview(form: FormData) {
  const id = parseId(form.get('question'));
  const requested = parseId(form.get('version'));
  if (!(await isLocalEditor()) || id === null) notFound();
  const outcome = await database().$transaction(async (tx) => {
    const [lock] = await tx.$queryRaw<{ id: bigint }[]>`SELECT id FROM questions WHERE id = ${id} FOR UPDATE`;
    if (!lock) return 'missing';
    const current = await tx.questions.findUniqueOrThrow({
      where: { id }, include: { answer_options: { orderBy: { id: 'asc' } } },
    });
    if (requested) {
      const version = await tx.question_versions.findFirst({ where: { id: requested, question_id: id, status: 'draft' } });
      const snapshot = storedContent(version?.content);
      const payload = version?.content;
      if (!version || !payload || typeof payload !== 'object' || !('baseVersion' in payload)
          || payload.baseVersion !== current.content_version || !snapshot || !validOptions(current.question_type, snapshot.options)) return 'stale';
      await tx.question_versions.update({ where: { id: requested }, data: { status: 'in_review' } });
    } else {
      if (current.status !== 'draft') return 'invalid';
      const content = questionContent(current);
      if (!validOptions(current.question_type, content.options)) return 'invalid';
      await tx.question_versions.create({ data: {
        question_id: id, status: 'in_review', content: { ...content, baseVersion: current.content_version },
      } });
    }
    if (current.status === 'draft') await tx.questions.update({ where: { id }, data: { status: 'in_review' } });
    return 'review';
  });
  if (outcome === 'missing') notFound();
  redirect('/questions/edit/' + id + '?notice=' + outcome);
}
