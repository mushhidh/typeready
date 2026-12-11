import { createHash } from 'node:crypto';
import type { Prisma } from '../generated/prisma/client';

export const reservedQuestionSources = ['Manual entry', 'ai-studio'];
export const importedQuestions: Prisma.questionsWhereInput = {
  source_bank: { not: null, notIn: reservedQuestionSources },
};

export function importDeletionFingerprint(ids: readonly bigint[]) {
  return createHash('sha256').update(ids.map(String).join(',')).digest('hex');
}

export async function removeImportedQuestionRecords(tx: Prisma.TransactionClient, ids: bigint[]) {
  if (!ids.length) return 0;

  const affected = await tx.$queryRaw<{ id: bigint }[]>`
    SELECT s.id FROM study_sessions s
    WHERE s.question_ids && ${ids}::bigint[]
       OR EXISTS (SELECT 1 FROM attempts a WHERE a.session_id = s.id AND a.question_id = ANY(${ids}::bigint[]))
       OR EXISTS (SELECT 1 FROM exam_items i WHERE i.session_id = s.id AND i.question_id = ANY(${ids}::bigint[]))
  `;
  const sessions = affected.map(({ id }) => id);
  await tx.attempts.deleteMany({ where: { question_id: { in: ids } } });
  await tx.exam_items.deleteMany({ where: { question_id: { in: ids } } });
  await tx.revision_state.deleteMany({ where: { question_id: { in: ids } } });
  await tx.question_versions.deleteMany({ where: { question_id: { in: ids } } });
  await tx.answer_options.deleteMany({ where: { question_id: { in: ids } } });
  if (sessions.length) {
    await tx.$executeRaw`
      UPDATE study_sessions s SET question_ids = ARRAY(
        SELECT item FROM unnest(s.question_ids) WITH ORDINALITY AS entry(item, step)
        WHERE item <> ALL(${ids}::bigint[]) ORDER BY step
      ) WHERE s.id = ANY(${sessions}::bigint[])
    `;
    await tx.$executeRaw`
      DELETE FROM exam_papers p
      WHERE p.session_id = ANY(${sessions}::bigint[]) AND NOT EXISTS (SELECT 1 FROM exam_items i WHERE i.session_id = p.session_id)
    `;
    await tx.$executeRaw`
      DELETE FROM study_sessions s
      WHERE s.id = ANY(${sessions}::bigint[]) AND cardinality(s.question_ids) = 0
        AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.session_id = s.id)
        AND NOT EXISTS (SELECT 1 FROM exam_papers p WHERE p.session_id = s.id)
    `;
    await tx.$executeRaw`UPDATE exam_items SET position = -position WHERE session_id = ANY(${sessions}::bigint[])`;
    await tx.$executeRaw`
      WITH ordered AS (
        SELECT session_id, question_id, row_number() OVER (PARTITION BY session_id ORDER BY position DESC)::int AS position
        FROM exam_items WHERE session_id = ANY(${sessions}::bigint[])
      )
      UPDATE exam_items i SET position = o.position FROM ordered o
      WHERE i.session_id = o.session_id AND i.question_id = o.question_id
    `;
    await tx.$executeRaw`
      UPDATE study_sessions s SET finished_at = now()
      WHERE s.id = ANY(${sessions}::bigint[]) AND s.finished_at IS NULL AND s.mode IN ('study','revision')
        AND NOT EXISTS (
          SELECT 1 FROM unnest(s.question_ids) AS remaining(id)
          WHERE NOT EXISTS (SELECT 1 FROM attempts a WHERE a.session_id = s.id AND a.question_id = remaining.id AND NOT a.is_retry)
             OR EXISTS (SELECT 1 FROM attempts a WHERE a.session_id = s.id AND a.question_id = remaining.id AND NOT a.is_retry AND NOT a.is_correct
               AND NOT EXISTS (SELECT 1 FROM attempts retry WHERE retry.session_id = s.id AND retry.question_id = remaining.id AND retry.is_retry))
        )
    `;
  }
  const removed = await tx.questions.deleteMany({ where: { ...importedQuestions, id: { in: ids } } });
  return removed.count;
}
