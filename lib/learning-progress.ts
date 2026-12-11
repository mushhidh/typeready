import { database } from './database';
import { finalizeExpiredExams } from './exams';
import { mistakeRecovery } from './recovery';

type QuestionHistory = {
  questionId: bigint;
  subjectId: bigint;
  system: string;
  subtopicId: bigint | null;
  subtopic: string | null;
  conceptId: bigint | null;
  concept: string | null;
  prompt: string;
  firstCorrect: boolean | null;
  misses: number;
  independentMisses: number;
  correctSinceLastMiss: number;
  dueAt: Date | null;
  due: boolean;
  mastery: number;
  attempts: number;
  lowConfidence: number;
  slowSeconds: number | null;
  daysSinceStudy: number | null;
  accuracy: number | null;
  confidentAccuracy?: number | null;
  importance: number;
  streak: number;
  correctSessions: number;
  confidentMisses: number;
  lastAttempt: Date | null;
  lastConfidence: string | null;
};

export type QuestionProgress = QuestionHistory & { recovery: ReturnType<typeof mistakeRecovery> };

export async function recentExamScores(email: string | null, aircraftId: bigint) {
  if (!email) return [];
  const exams = await database().study_sessions.findMany({
    where: { learners: { email }, aircraft_id: aircraftId, mode: 'exam', finished_at: { not: null },
      exam_papers: { isNot: null }, question_ids: { isEmpty: false } },
    select: { id: true, question_ids: true, _count: { select: { attempts: { where: { is_correct: true, is_retry: false } } } } },
    orderBy: [{ finished_at: 'desc' }, { id: 'desc' }], take: 5,
  });
  return exams.map(exam => ({
    id: exam.id, correct: exam._count.attempts, total: exam.question_ids.length,
    percent: Math.round(exam._count.attempts / exam.question_ids.length * 100),
  }));
}

export async function questionProgress(email: string | null, aircraftId: bigint) {
  await finalizeExpiredExams(email);
  const questions = await database().$queryRaw<QuestionHistory[]>`
    WITH learner_attempts AS (
      SELECT a.question_id, a.is_correct, a.id, a.answered_at, a.confidence, a.response_ms, a.session_id, a.is_retry
      FROM attempts a
      JOIN study_sessions s ON s.id = a.session_id
      JOIN learners l ON l.id = s.learner_id
      JOIN questions current_question ON current_question.id = a.question_id AND current_question.knowledge_version = a.knowledge_version
      WHERE l.email = ${email}
    ), activity AS (
      SELECT question_id, count(*)::int AS attempts,
             count(*) FILTER (WHERE confidence IN ('guessing', 'unsure'))::int AS low_confidence,
             avg(response_ms / 1000.0)::float8 AS slow_seconds,
             extract(epoch FROM clock_timestamp() - max(answered_at))::float8 / 86400 AS days_since_study,
             (avg(is_correct::int) FILTER (WHERE NOT is_retry))::float8 AS accuracy,
             (avg((is_correct AND confidence = 'confident')::int)
               FILTER (WHERE NOT is_retry AND confidence IS NOT NULL))::float8 AS confident_accuracy,
             max(answered_at) AS last_attempt,
             count(*) FILTER (WHERE NOT is_correct AND confidence = 'confident')::int AS confident_misses,
             count(DISTINCT session_id) FILTER (WHERE is_correct AND NOT is_retry AND confidence IS DISTINCT FROM 'guessing')::int AS correct_sessions,
             (array_agg(confidence ORDER BY id DESC))[1] AS last_confidence
      FROM learner_attempts GROUP BY question_id
    ), first_attempt AS (
      SELECT DISTINCT ON (question_id) question_id, is_correct
      FROM learner_attempts ORDER BY question_id, id
    ), missed_attempts AS (
      SELECT question_id, count(*)::integer AS misses, count(*) FILTER (WHERE NOT is_retry)::int AS independent_misses, max(id) AS last_miss
      FROM learner_attempts WHERE NOT is_correct GROUP BY question_id
    ), recovery_attempts AS (
      SELECT a.question_id, count(DISTINCT (a.answered_at AT TIME ZONE 'Asia/Karachi')::date)::integer AS correct_after
      FROM learner_attempts a JOIN missed_attempts m ON m.question_id = a.question_id
      WHERE a.is_correct AND NOT a.is_retry AND a.confidence IS DISTINCT FROM 'guessing' AND a.id > m.last_miss GROUP BY a.question_id
    )
    SELECT q.id AS "questionId", s.id AS "subjectId", s.name AS system, q.prompt,
           st.id AS "subtopicId", st.name AS subtopic, kc.id AS "conceptId", kc.name AS concept,
           first_attempt.is_correct AS "firstCorrect",
           coalesce(r.mastery, 0)::float8 AS mastery,
           coalesce(activity.attempts, 0)::int AS attempts,
           coalesce(activity.low_confidence, 0)::int AS "lowConfidence",
           activity.slow_seconds AS "slowSeconds",
           activity.days_since_study AS "daysSinceStudy",
           activity.accuracy AS accuracy, q.revision_importance AS importance,
           activity.confident_accuracy AS "confidentAccuracy",
           coalesce(r.correct_streak, 0)::int AS streak,
           coalesce(activity.correct_sessions, 0)::int AS "correctSessions",
           coalesce(activity.confident_misses, 0)::int AS "confidentMisses",
           activity.last_attempt AS "lastAttempt", activity.last_confidence AS "lastConfidence",
           coalesce(missed_attempts.misses, 0) AS misses,
           coalesce(missed_attempts.independent_misses, 0) AS "independentMisses",
           coalesce(recovery_attempts.correct_after, 0) AS "correctSinceLastMiss",
           CASE WHEN first_attempt.question_id IS NOT NULL THEN coalesce(r.due_at, now()) END AS "dueAt",
           first_attempt.question_id IS NOT NULL AND coalesce(r.due_at, now()) <= now() AS due
    FROM questions q
    JOIN question_applicability qa ON qa.question_id = q.id
    JOIN subjects s ON s.id = qa.subject_id
    LEFT JOIN subject_subtopics st ON st.id = qa.subtopic_id
    LEFT JOIN knowledge_concepts kc ON kc.id = qa.concept_id
    LEFT JOIN activity ON activity.question_id = q.id
    LEFT JOIN first_attempt ON first_attempt.question_id = q.id
    LEFT JOIN missed_attempts ON missed_attempts.question_id = q.id
    LEFT JOIN recovery_attempts ON recovery_attempts.question_id = q.id
    LEFT JOIN learners l ON l.email = ${email}
    LEFT JOIN revision_state r ON r.learner_id = l.id AND r.question_id = q.id
    WHERE qa.aircraft_id = ${aircraftId} AND q.status = 'published'
    ORDER BY s.name, q.id
  `;
  return questions.map((question): QuestionProgress => ({
    ...question,
    recovery: mistakeRecovery(question.independentMisses, question.correctSinceLastMiss),
  }));
}

type ProgressCount = {
  id: bigint;
  name: string;
  total: number;
  attempted: number;
  firstCorrect: number;
  missed: number;
  mastery: number;
};

function progressCount(id: bigint, name: string): ProgressCount {
  return { id, name, total: 0, attempted: 0, firstCorrect: 0, missed: 0, mastery: 0 };
}

function includeQuestion(count: ProgressCount, question: QuestionProgress) {
  count.total++;
  count.attempted += Number(question.firstCorrect !== null);
  count.firstCorrect += Number(question.firstCorrect === true);
  count.missed += Number(question.recovery.unresolved);
  count.mastery += question.mastery ?? 0;
}

export function bySystem(questions: QuestionProgress[]) {
  const systems = new Map<bigint, ProgressCount>();
  for (const question of questions) {
    const system = systems.get(question.subjectId) ?? progressCount(question.subjectId, question.system);
    includeQuestion(system, question);
    systems.set(system.id, system);
  }
  return [...systems.values()];
}

export function bySubtopic(questions: QuestionProgress[]) {
  const topics = new Map<bigint, ProgressCount & { system: string; concepts: Map<bigint, ProgressCount> }>();
  for (const question of questions) {
    if (question.subtopicId === null || question.subtopic === null) continue;
    const topic = topics.get(question.subtopicId) ?? {
      ...progressCount(question.subtopicId, question.subtopic),
      system: question.system,
      concepts: new Map<bigint, ProgressCount>(),
    };
    includeQuestion(topic, question);
    topics.set(topic.id, topic);
    if (question.conceptId === null || question.concept === null) continue;
    const concept = topic.concepts.get(question.conceptId) ?? progressCount(question.conceptId, question.concept);
    includeQuestion(concept, question);
    topic.concepts.set(concept.id, concept);
  }
  return [...topics.values()].sort((a, b) => a.system.localeCompare(b.system) || a.name.localeCompare(b.name));
}
