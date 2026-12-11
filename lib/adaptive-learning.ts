import type { QuestionProgress } from './learning-progress';
import { estimatedRetention, studyPriority } from './study-priority';
export const revisionLimits = [10, 20, 30, 40];

type SessionAnswer = { question_id: bigint; is_correct: boolean; is_retry: boolean };

export function revisionQueue(ids: bigint[], attempts: SessionAnswer[]) {
  const originals = new Map(attempts.filter((attempt) => !attempt.is_retry).map((attempt) => [attempt.question_id, attempt]));
  const retried = new Set(attempts.filter((attempt) => attempt.is_retry).map((attempt) => attempt.question_id));
  const unseen = ids.filter((id) => !originals.has(id));
  const retry = ids.filter((id) => originals.get(id)?.is_correct === false && !retried.has(id));
  return { next: unseen[0] ?? retry[0], isRetry: unseen.length === 0 && retry.length > 0, answered: originals.size, retryCount: retry.length };
}

export function knowledgeStatus(question: QuestionProgress) {
  if (!question.attempts) return 'Not attempted';
  if (question.recovery.unresolved) return 'Weak';
  if (question.due && question.streak > 0) return 'Revision due';
  if (question.mastery >= 0.8 && question.correctSessions >= 3) return 'Mastered';
  if (question.streak >= 2) return 'Familiar';
  return 'Learning';
}

export function reviewPlan(questions: QuestionProgress[], limit: number, includeNew: boolean) {
  const due = questions.filter((question) => question.due);
  const weak = questions.filter((question) => studyPriority(question) >= 34);
  const untouched = questions.filter((question) => !question.attempts);
  const candidates = questions.filter((question) => question.due || studyPriority(question) >= 34)
    .sort((a, b) => studyPriority(b) - studyPriority(a) || Number(b.due) - Number(a.due));
  const reserved = includeNew ? Math.min(untouched.length, Math.max(1, Math.floor(limit / 5))) : 0;
  const reviews = candidates.slice(0, limit - reserved);
  const pickedTopics = new Set(reviews.map((entry) => entry.conceptId).filter((id) => id !== null));
  const newQuestions = reserved ? untouched.sort((a, b) =>
    Number((b.conceptId !== null && pickedTopics.has(b.conceptId))) - Number((a.conceptId !== null && pickedTopics.has(a.conceptId))) || b.importance - a.importance,
  ).slice(0, limit - reviews.length) : [];
  const entries = [...reviews, ...newQuestions];
  return { entries, reviews, newQuestions, due: due.length, weak: weak.length,
    minutes: Math.ceil(entries.reduce((sum, item) => sum + Math.min(120, Math.max(10, item.slowSeconds ?? 30)), 0) / 60) };
}

export function studyReadiness(questions: QuestionProgress[], exams: { correct: number; total: number }[]) {
  const seen = questions.filter(question => question.accuracy !== null);
  const minimum = Math.min(20, questions.length);
  const attempted = seen.length;
  if (!minimum || attempted < minimum) return { score: null, attempted, minimum };

  // Unseen questions contribute no evidence, even after a perfect short exam.
  const points = seen.reduce((sum, question) => sum + 30
    + 25 * question.mastery
    + 15 * (question.accuracy ?? 0)
    + 15 * (estimatedRetention(question) ?? 0) / 100
    + 5 * (question.confidentAccuracy ?? 0), 0);
  const examTotal = exams.reduce((sum, exam) => sum + exam.total, 0);
  const examCorrect = exams.reduce((sum, exam) => sum + exam.correct, 0);
  const examPoints = examTotal ? 10 * examCorrect / examTotal : 0;
  const percent = points / questions.length + examPoints;
  const score = attempted < questions.length ? Math.min(99, Math.round(percent)) : Math.round(percent);
  return { score, attempted, minimum };
}
