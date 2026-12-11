import { database } from './database';

export function formId(value: unknown) {
  return typeof value === 'string' && /^[1-9]\d{0,17}$/.test(value) ? BigInt(value) : null;
}

export function todayInKarachi() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Karachi', dateStyle: 'short' }).format(new Date());
}

export const goalPurposes = ['Type rating', 'Recurrent training', 'Examination', 'Interview'];

export function publishedCards(aircraftId: bigint, subjectId: bigint | null = null, conceptId: bigint | null = null) {
  return database().question_applicability.findMany({
    where: {
      aircraft_id: aircraftId, subject_id: subjectId ?? undefined, concept_id: conceptId ?? undefined,
      questions: { status: 'published', answer_options: { some: { is_correct: true } } },
    },
    select: {
      question_id: true, subject_id: true, concept_id: true,
      subjects: { select: { name: true } },
      knowledge_concepts: { select: { name: true } },
      questions: { select: {
        prompt: true, explanation: true, source_reference: true,
        answer_options: { where: { is_correct: true }, select: { answer_text: true }, orderBy: { id: 'asc' } },
      } },
    },
    orderBy: { question_id: 'asc' },
  });
}
