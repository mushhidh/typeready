import { database } from './database';

export async function revisionPreferences(email: string | null, aircraft: bigint) {
  if (email) {
    const [saved] = await database().$queryRaw<{ question_limit: number; include_new: boolean }[]>`
      SELECT question_limit, include_new FROM revision_preferences p
      JOIN learners l ON l.id = p.learner_id WHERE l.email = ${email} AND p.aircraft_id = ${aircraft}
    `;
    if (saved) return saved;
  }
  return { question_limit: 30, include_new: true };
}
