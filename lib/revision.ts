import type { QuestionProgress } from './learning-progress';

const sessionLimit = 20;
const reinforcementLimit = 4;

type RevisionGroup = {
  subjectId: bigint;
  system: string;
  due: number;
  weakDue: number;
  related: number;
  questions: QuestionProgress[];
};

export function revisionPlan(questions: QuestionProgress[]) {
  const pressure = new Map<bigint, number>();
  const dueBySystem = new Map<bigint, QuestionProgress[]>();
  const unattemptedByConcept = new Map<bigint, QuestionProgress>();
  let due = 0;
  let scheduled = 0;
  for (const question of questions) {
    if (question.recovery.unresolved && question.conceptId !== null) {
      pressure.set(question.conceptId, (pressure.get(question.conceptId) ?? 0) + (question.recovery.recurring ? 2 : 1));
    }
    if (question.due) {
      const group = dueBySystem.get(question.subjectId) ?? [];
      group.push(question);
      dueBySystem.set(question.subjectId, group);
      due++;
    } else if (question.dueAt) {
      scheduled++;
    } else if (question.firstCorrect === null && question.conceptId !== null && !unattemptedByConcept.has(question.conceptId)) {
      unattemptedByConcept.set(question.conceptId, question);
    }
  }

  const priority = (question: QuestionProgress) => question.conceptId === null ? 0 : pressure.get(question.conceptId) ?? 0;
  const groups: RevisionGroup[] = [];
  for (const [subjectId, questionsDue] of dueBySystem) {
    questionsDue.sort((a, b) => priority(b) - priority(a)
      || Number(b.recovery.unresolved) - Number(a.recovery.unresolved)
      || (a.dueAt?.getTime() ?? 0) - (b.dueAt?.getTime() ?? 0));

    const chosen = questionsDue.slice(0, sessionLimit);
    const capacity = Math.min(reinforcementLimit, sessionLimit - chosen.length);
    const selectedConcepts = new Set<bigint>();
    const related: QuestionProgress[] = [];
    for (const question of chosen) {
      if (related.length >= capacity) break;
      const concept = question.conceptId;
      if (concept === null || !priority(question) || selectedConcepts.has(concept)) continue;
      selectedConcepts.add(concept);
      const candidate = unattemptedByConcept.get(concept);
      if (candidate) related.push(candidate);
    }
    groups.push({
      subjectId, system: chosen[0].system, due: questionsDue.length,
      weakDue: questionsDue.filter((question) => priority(question) > 0).length,
      related: related.length, questions: [...chosen, ...related],
    });
  }
  groups.sort((a, b) => b.weakDue - a.weakDue || a.system.localeCompare(b.system));
  return { due, scheduled, groups };
}
