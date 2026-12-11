'use server';

import { notFound, redirect } from 'next/navigation';
import { selectedAircraft } from '../../../lib/aircraft';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { signedInLearner } from '../../../lib/study-learner';
import { isLocalEditor } from '../../../lib/local-access';

const page = '/admin/taxonomy';

export async function saveTaxonomy(form: FormData) {
  if (!(await isLocalEditor())) notFound();
  const { id: aircraftId } = await selectedAircraft();
  const parent = parseId(form.get('parent'));
  const subject = parseId(form.get('subject'));
  const entry = parseId(form.get('entry'));
  const name = String(form.get('name') ?? '').trim();
  const kind = form.get('kind');
  const path = subject === null ? page : `${page}?system=${subject}`;
  const notify = (notice: string) => redirect(`${path}${subject === null ? '?' : '&'}notice=${notice}`);
  if (!name || name.length > 100 || subject === null || parent === null) return notify('invalid');

  const db = database();
  const system = await db.subjects.findFirst({ where: { id: subject, aircraft_id: aircraftId }, select: { id: true } });
  if (!system) return notify('invalid');
  try {
    if (kind === 'subtopic' && parent === system.id) {
      if (entry === null) {
        await db.subject_subtopics.create({ data: { subject_id: system.id, name } });
      } else {
        const result = await db.subject_subtopics.updateMany({ where: { id: entry, subject_id: system.id }, data: { name } });
        if (!result.count) return notify('invalid');
      }
    } else if (kind === 'concept') {
      const subtopic = await db.subject_subtopics.findFirst({ where: { id: parent, subject_id: system.id }, select: { id: true } });
      if (!subtopic) return notify('invalid');
      if (entry === null) {
        await db.knowledge_concepts.create({ data: { subtopic_id: subtopic.id, name } });
      } else {
        const result = await db.knowledge_concepts.updateMany({ where: { id: entry, subtopic_id: subtopic.id }, data: { name } });
        if (!result.count) return notify('invalid');
      }
    } else {
      return notify('invalid');
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return notify('duplicate');
    throw error;
  }
  notify('saved');
}

export async function deleteTaxonomy(form: FormData) {
  if (!(await signedInLearner())?.is_admin) notFound();
  const system = parseId(form.get('system'));
  const entry = parseId(form.get('entry'));
  const kind = form.get('kind');
  if (system === null || entry === null || (kind !== 'subtopic' && kind !== 'concept')) notFound();

  const { id: aircraft } = await selectedAircraft();
  const removed = await database().$transaction(async (tx) => {
    if (kind === 'concept') {
      const [concept] = await tx.$queryRaw<{ id: bigint }[]>`
        SELECT c.id FROM knowledge_concepts c
        JOIN subject_subtopics t ON t.id = c.subtopic_id
        JOIN subjects s ON s.id = t.subject_id
        WHERE c.id = ${entry} AND s.id = ${system} AND s.aircraft_id = ${aircraft}
        FOR UPDATE OF c
      `;
      if (!concept) return false;
      await tx.question_applicability.updateMany({ where: { concept_id: entry }, data: { concept_id: null } });
      await tx.knowledge_concepts.delete({ where: { id: entry } });
    } else {
      const [subtopic] = await tx.$queryRaw<{ id: bigint }[]>`
        SELECT t.id FROM subject_subtopics t JOIN subjects s ON s.id = t.subject_id
        WHERE t.id = ${entry} AND s.id = ${system} AND s.aircraft_id = ${aircraft}
        FOR UPDATE OF t
      `;
      if (!subtopic) return false;
      await tx.$queryRaw`SELECT id FROM knowledge_concepts WHERE subtopic_id = ${entry} ORDER BY id FOR UPDATE`;
      await tx.question_applicability.updateMany({
        where: { subtopic_id: entry }, data: { subtopic_id: null, concept_id: null },
      });
      await tx.knowledge_concepts.deleteMany({ where: { subtopic_id: entry } });
      await tx.subject_subtopics.delete({ where: { id: entry } });
    }
    return true;
  });
  redirect(page + '?system=' + system + '&notice=' + (removed ? 'deleted' : 'missing'));
}
