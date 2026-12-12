'use server';

import { notFound, redirect } from 'next/navigation';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { validOptions } from '../../../lib/question-bank';

export async function createQuestion(form: FormData) {
  if (!(await isLocalEditor())) notFound();
  const db = database();
  const prompt = String(form.get('prompt') ?? '').trim();
  const explanation = String(form.get('explanation') ?? '').trim();
  const reference = String(form.get('reference') ?? '').trim();
  const type = String(form.get('type'));
  const code = String(form.get('code') ?? '').trim();
  const difficulty = Number(form.get('difficulty'));
  const importance = Number(form.get('importance'));
  const systems = [...new Set(form.getAll('system').map(parseId).filter((id) => id !== null))];
  const subtopic = parseId(form.get('subtopic'));
  const concept = parseId(form.get('concept'));
  const correct = new Set(form.getAll('correct').map(String));
  const texts = type === 'true_false' ? ['True', 'False'] : form.getAll('option').map((value) => String(value).trim());
  const options = texts.map((text, index) => ({ text, correct: correct.has(String(index)) })).filter(({ text }) => text);
  if (!prompt || prompt.length > 2000 || explanation.length > 6000 || reference.length > 2000
      || !/^[A-Za-z0-9_-]{0,40}$/.test(code) || !systems.length || !validOptions(type, options)
      || !Number.isInteger(importance) || importance < 1 || importance > 5
      || !Number.isInteger(difficulty) || difficulty < 0 || difficulty > 5) redirect('/questions/new?notice=invalid');

  const upload = form.get('image');
  const buffer = upload instanceof File && upload.size > 0 && upload.size <= 524288
    ? Buffer.from(await upload.arrayBuffer()) : null;
  const contentType = buffer?.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' ? 'image/png'
    : buffer?.subarray(0, 3).toString('hex') === 'ffd8ff' ? 'image/jpeg'
      : buffer?.subarray(0, 4).toString() === 'RIFF' && buffer.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : null;
  if ((type === 'image' || upload instanceof File && upload.size > 0) && (!buffer || !contentType)) redirect('/questions/new?notice=image');

  const id = await db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('typeready-bank-import'))::text`;
    const matches = await tx.subjects.findMany({ where: { id: { in: systems }, aircraft_id: { not: null } } });
    if (matches.length !== systems.length || new Set(matches.map(({ aircraft_id }) => aircraft_id)).size !== matches.length) return null;
    const primary = matches.find(({ id }) => id === systems[0])!;
    if (subtopic && !await tx.subject_subtopics.findFirst({ where: { id: subtopic, subject_id: primary.id } })) return null;
    if (concept && (!subtopic || !await tx.knowledge_concepts.findFirst({ where: { id: concept, subtopic_id: subtopic } }))) return null;
    const duplicate = await tx.questions.findFirst({ where: { OR: [
      { prompt: { equals: prompt, mode: 'insensitive' }, question_applicability: { some: { subject_id: { in: systems } } } },
      ...(code ? [{ source_bank: 'Manual entry', source_qid: code }] : []),
    ] }, select: { id: true } });
    if (duplicate) return 'duplicate';
    const created = await tx.questions.create({ data: {
      subject_id: primary.id, prompt, explanation: explanation || null, source_reference: reference || null,
      question_type: type, difficulty: difficulty || null, revision_importance: importance,
      source_bank: 'Manual entry', source_qid: code || null,
      answer_options: { create: options.map((option) => ({ answer_text: option.text, is_correct: option.correct })) },
    }, select: { id: true } });
    await tx.question_applicability.update({
      where: { question_id_aircraft_id: { question_id: created.id, aircraft_id: primary.aircraft_id } },
      data: { subtopic_id: subtopic, concept_id: concept },
    });
    await tx.question_applicability.createMany({ data: matches.filter(({ id }) => id !== primary.id)
      .map((entry) => ({ question_id: created.id, aircraft_id: entry.aircraft_id, subject_id: entry.id })) });
    if (buffer && contentType) await tx.$executeRaw`
      INSERT INTO question_images (question_id, content_type, bytes) VALUES (${created.id}, ${contentType}, ${buffer})
    `;
    return created.id;
  });
  if (id === 'duplicate') redirect('/questions/new?notice=duplicate');
  if (!id) redirect('/questions/new?notice=invalid');
  redirect('/questions/edit/' + id);
}
