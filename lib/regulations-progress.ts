import { database } from './database';

export async function regulationsProgress(email: string | null) {
  return database().$queryRaw<{
    id: bigint; total: number; correct: number; incorrect: number;
  }[]>`
    WITH latest AS (
      SELECT DISTINCT ON (a.question_id) a.question_id, a.is_correct
      FROM attempts a
      JOIN study_sessions s ON s.id = a.session_id
      JOIN learners l ON l.id = s.learner_id
      JOIN questions q ON q.id = a.question_id AND q.knowledge_version = a.knowledge_version
      WHERE l.email = ${email} AND q.regulations AND NOT a.is_retry
      ORDER BY a.question_id, a.answered_at DESC, a.id DESC
    )
    SELECT q.subject_id AS id, count(*)::int AS total,
      count(*) FILTER (WHERE latest.is_correct)::int AS correct,
      count(*) FILTER (WHERE NOT latest.is_correct)::int AS incorrect
    FROM questions q LEFT JOIN latest ON latest.question_id = q.id
    WHERE q.regulations AND q.status = 'published' GROUP BY q.subject_id
  `;
}
