import type { QuestionProgress } from './learning-progress';

export const reviewIntervals = [1, 3, 7, 14, 30, 60, 90];

export function estimatedRetention(question: QuestionProgress) {
  if (!question.attempts) return null;
  const age = Math.max(0, question.daysSinceStudy ?? 0);
  const interval = reviewIntervals[Math.max(0, Math.min(question.streak - 1, reviewIntervals.length - 1))];
  const evidence = Math.min(1, 0.35 + question.mastery * 0.65);
  return Math.round(evidence * Math.pow(0.75, age / interval) * 100);
}

export function studyPriority(question: QuestionProgress) {
  if (!question.attempts) return 0;
  return (1 - (question.accuracy ?? 0)) * 30
    + (1 - question.mastery) * 15
    + Math.min(question.misses, 4) * (question.recovery.unresolved ? 5 : 1)
    + (question.recovery.unresolved ? Math.min(question.confidentMisses, 3) * 9 : 0)
    + (question.importance - 3) * 3
    + (question.recovery.unresolved ? 12 : 0)
    + (question.lowConfidence / question.attempts) * 12
    + Math.min(Math.max(0, (question.slowSeconds ?? 0) - 20) / 5, 8)
    + (100 - (estimatedRetention(question) ?? 100)) / 10
    + (question.due ? 12 : 0);
}

export function studyRecommendations(questions: QuestionProgress[]) {
  const ranked = questions.map((question) => ({ question, score: studyPriority(question) }))
    .filter(({ score, question }) => question.due || score >= 34)
    .sort((a, b) => b.score - a.score || (a.question.questionId < b.question.questionId ? -1 : 1));
  const groups = new Map<bigint, typeof ranked>();
  for (const row of ranked) {
    const id = row.question.subjectId;
    const group = groups.get(id) ?? [];
    group.push(row);
    groups.set(id, group);
  }
  return [...groups].map(([subject, rows]) => {
    const entries = rows.slice(0, 20).map(({ question }) => question);
    const lead = entries[0];
    const system = questions.filter((question) => question.subjectId === subject);
    const reason = lead.recovery.unresolved && lead.confidentMisses ? 'Confident incorrect answer'
      : lead.recovery.unresolved && lead.recovery.recurring ? 'Repeated mistakes'
      : lead.due ? 'Revision due'
        : lead.lowConfidence ? 'Low confidence'
          : (lead.slowSeconds ?? 0) > 30 ? 'Longer response times' : 'Low mastery';
    return {
      subject, system: lead.system, entries, reason,
      mastery: Math.round(system.reduce((sum, item) => sum + item.mastery, 0) / system.length * 100),
    };
  });
}
