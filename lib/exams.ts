import type { Prisma } from '../generated/prisma/client';
import { database } from './database';
import { storedContent } from './question-content';
import { gradeOptions } from './question-bank';
import { recordAttempt } from './record-attempt';

export const examTimeLimits = [0, 5, 10, 15, 30, 45, 60, 90];

export async function lockExam(tx: Prisma.TransactionClient, id: bigint, email: string) {
  const [session] = await tx.$queryRaw<{ id: bigint; learner_id: bigint; finished: boolean }[]>`
    SELECT s.id, s.learner_id, s.finished_at IS NOT NULL AS finished
    FROM study_sessions s JOIN learners l ON l.id = s.learner_id
    WHERE s.id = ${id} AND s.mode = 'exam' AND l.email = ${email}
    FOR UPDATE OF s
  `;
  return session ?? null;
}

export async function examExpired(tx: Prisma.TransactionClient, id: bigint) {
  const [paper] = await tx.$queryRaw<{ expired: boolean }[]>`
    SELECT coalesce(deadline_at <= clock_timestamp(), false) AS expired FROM exam_papers WHERE session_id = ${id}
  `;
  return paper?.expired ?? true;
}

export async function finishLockedExam(tx: Prisma.TransactionClient, sessionId: bigint, learnerId: bigint) {
  const items = await tx.exam_items.findMany({
    where: { session_id: sessionId, option_id: { not: null } },
    orderBy: { position: 'asc' },
  });
  for (const item of items) {
    const snapshot = storedContent(item.content);
    if (!snapshot || item.option_id === null) throw Error('Invalid saved exam answer.');
    const selectedOptions = item.selected_options.length ? item.selected_options : [item.option_id];
    const correct = gradeOptions(snapshot.options, selectedOptions.map(String));
    if (correct === null) throw Error('Invalid saved exam answer.');
    await recordAttempt(tx, {
      sessionId, learnerId, questionId: item.question_id, optionId: item.option_id, correct, selectedOptions, snapshot, responseMs: item.response_ms,
      confidence: item.confidence === 'guessing' || item.confidence === 'unsure' || item.confidence === 'confident' ? item.confidence : null,
    });
  }
  await tx.$executeRaw`UPDATE study_sessions SET finished_at = clock_timestamp() WHERE id = ${sessionId}`;
}

export async function finalizeExpiredExams(email: string | null) {
  if (!email) return;
  const db = database();
  const pending = await db.$queryRaw<{ id: bigint }[]>`
    SELECT s.id FROM study_sessions s JOIN learners l ON l.id = s.learner_id
    JOIN exam_papers p ON p.session_id = s.id
    WHERE l.email = ${email} AND s.finished_at IS NULL AND p.deadline_at <= clock_timestamp()
  `;
  for (const { id } of pending) {
    await db.$transaction(async (tx) => {
      const session = await lockExam(tx, id, email);
      if (session && !session.finished && await examExpired(tx, id)) await finishLockedExam(tx, id, session.learner_id);
    }, { timeout: 15000 });
  }
}
