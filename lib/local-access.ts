import { headers } from 'next/headers';
import { database } from './database';
import { signedInLearner } from './study-learner';

export async function isLocalEditor() {
  const learner = await signedInLearner();
  if (learner?.is_admin) return true;
  if (process.env.NODE_ENV !== 'development') return false;
  const host = (await headers()).get('host');
  if (host !== '127.0.0.1:3000' && host !== 'localhost:3000') return false;
  const admin = await database().learners.findFirst({ where: { is_admin: true }, select: { id: true } });
  return admin === null;
}
