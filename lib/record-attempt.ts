import type { Prisma } from '../generated/prisma/client';
import type { QuestionContent } from './question-content';
import { reviewIntervals } from './study-priority';

type Answer = {
  sessionId: bigint;
  learnerId: bigint;
  questionId: bigint;
  optionId: bigint;
  selectedOptions?: bigint[];
  correct: boolean;
  snapshot: QuestionContent;
  confidence?: 'guessing' | 'unsure' | 'confident' | null;
  responseMs?: number | null;
  retry?: boolean;
};

export async function recordAttempt(tx: Prisma.TransactionClient, answer: Answer) {
  const { sessionId, learnerId, questionId, optionId, correct, snapshot, confidence = null, responseMs = null, retry = false } = answer;
  const [attempt] = await tx.$queryRaw<{ id: bigint; question_id: bigint; is_correct: boolean; is_retry: boolean }[]>`
    INSERT INTO attempts (session_id, question_id, option_id, is_correct, feedback_snapshot, confidence, response_ms, is_retry, selected_options, knowledge_version)
    VALUES (${sessionId}, ${questionId}, ${optionId}, ${correct}, ${JSON.stringify(snapshot)}::jsonb, ${confidence}, ${responseMs}, ${retry}, ${answer.selectedOptions ?? [optionId]}::bigint[], ${snapshot.knowledgeVersion ?? 0})
    RETURNING id, question_id, is_correct, is_retry
  `;
  if (retry) return attempt;
  const [current] = await tx.$queryRaw<{ knowledge_version: number }[]>`
    SELECT knowledge_version FROM questions WHERE id = ${questionId} FOR SHARE
  `;
  if (current?.knowledge_version !== (snapshot.knowledgeVersion ?? 0)) return attempt;

  const qualifies = correct && confidence !== 'guessing' && confidence !== 'unsure';
  const penalty = confidence === 'confident' ? 0.35 : 0.2;
  await tx.$executeRaw`
    INSERT INTO revision_state (learner_id, question_id, mastery, correct_streak, due_at, last_advance_at)
    VALUES (${learnerId}, ${questionId}, CASE WHEN ${qualifies} THEN .2 ELSE 0 END,
            CASE WHEN ${qualifies} THEN 1 ELSE 0 END,
            now() + CASE WHEN ${correct} THEN interval '1 day' ELSE interval '10 minutes' END,
            CASE WHEN ${qualifies} THEN now() END)
    ON CONFLICT (learner_id, question_id) DO UPDATE SET
      correct_streak = CASE WHEN NOT ${correct} THEN 0
        WHEN ${qualifies} AND (revision_state.last_advance_at IS NULL OR revision_state.last_advance_at <= now() - interval '20 hours')
        THEN least(revision_state.correct_streak + 1, 7) ELSE revision_state.correct_streak END,
      mastery = CASE WHEN NOT ${correct} THEN greatest(0, revision_state.mastery - ${penalty}::numeric)
        WHEN ${qualifies} AND (revision_state.last_advance_at IS NULL OR revision_state.last_advance_at <= now() - interval '20 hours')
        THEN least(1, revision_state.mastery + .2) ELSE revision_state.mastery END,
      due_at = CASE WHEN NOT ${correct} THEN now() + interval '10 minutes'
        WHEN NOT ${qualifies} THEN now() + interval '1 day'
        WHEN revision_state.last_advance_at IS NULL OR revision_state.last_advance_at <= now() - interval '20 hours'
        THEN now() + make_interval(days => (${reviewIntervals}::int[])[least(revision_state.correct_streak + 1, 7)])
        ELSE revision_state.due_at END,
      last_advance_at = CASE WHEN NOT ${correct} THEN NULL
        WHEN ${qualifies} AND (revision_state.last_advance_at IS NULL OR revision_state.last_advance_at <= now() - interval '20 hours')
        THEN now() ELSE revision_state.last_advance_at END
  `;
  return attempt;
}
