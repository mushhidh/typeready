'use server';

import { parseId } from '../../lib/atr';
import { database } from '../../lib/database';
import { learnerEmail } from '../../lib/study-learner';

export async function reportQuestion(session: string, question: string, note: string) {
  if (typeof note !== 'string' || note.length > 1000 || note.includes('\0')) return false;
  const sessionId = parseId(session);
  const questionId = parseId(question);
  const email = await learnerEmail();
  if (!email || !sessionId || !questionId) return false;
  const db = database();
  const owned = await db.study_sessions.findFirst({
    where: {
      id: sessionId, learners: { email }, mode: { in: ['study', 'revision'] },
      question_ids: { has: questionId },
    },
    select: { learner_id: true },
  });
  if (!owned) return false;
  await db.$executeRaw`
    INSERT INTO question_reports (question_id, learner_id, note)
    VALUES (${questionId}, ${owned.learner_id}, ${note.trim()})
    ON CONFLICT (question_id, learner_id) WHERE resolved_at IS NULL DO NOTHING
  `;
  return true;
}
