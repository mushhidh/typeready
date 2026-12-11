import { parseId } from './atr';
import { database } from './database';

export function readFocus(value: unknown) {
  if (typeof value !== 'string') return null;
  const [kind, rawId, extra] = value.split(':');
  const id = parseId(rawId);
  if ((kind !== 'subtopic' && kind !== 'concept') || id === null || extra !== undefined) return null;
  return { kind, id } as const;
}

export async function resolveFocus(value: unknown, subjectId?: bigint) {
  const focus = readFocus(value);
  if (!focus) return null;
  const db = database();
  if (focus.kind === 'concept') {
    const concept = await db.knowledge_concepts.findFirst({
      where: { id: focus.id, subject_subtopics: { subject_id: subjectId } },
      select: { id: true, name: true, subject_subtopics: { select: { id: true, name: true, subject_id: true } } },
    });
    if (!concept) return null;
    return {
      subjectId: concept.subject_subtopics.subject_id, subtopicId: concept.subject_subtopics.id,
      conceptId: concept.id, label: `${concept.subject_subtopics.name} · ${concept.name}`,
    };
  }

  const subtopic = await db.subject_subtopics.findFirst({
    where: { id: focus.id, subject_id: subjectId },
    select: { id: true, name: true, subject_id: true },
  });
  return subtopic ? { subjectId: subtopic.subject_id, subtopicId: subtopic.id, conceptId: null, label: subtopic.name } : null;
}
