'use server';

import { createHash, randomBytes } from 'node:crypto';
import { hashPassword } from '../../../lib/credentials';
import { database } from '../../../lib/database';
import { signedInLearner } from '../../../lib/study-learner';

type RecoveryState = { code?: string; message?: string; success?: boolean };
const digest = (value: string) => createHash('sha256').update(value).digest('hex');

export async function generateRecoveryCode(): Promise<RecoveryState> {
  const learner = await signedInLearner();
  if (!learner) return { message: 'Sign in to generate a recovery code.' };
  const code = randomBytes(24).toString('hex');
  await database().learners.update({ where: { id: learner.id }, data: { recovery_hash: digest(code) } });
  return { code };
}

export async function resetPassword(_: RecoveryState, form: FormData): Promise<RecoveryState> {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const code = String(form.get('code') ?? '').replace(/[\s-]/g, '').toLowerCase();
  const password = String(form.get('password') ?? '');
  if (email.length > 254 || !/^[a-f\d]{48}$/.test(code) || password.length < 12 || password.length > 128) {
    return { message: 'Enter the account email, recovery code, and a password between 12 and 128 characters.' };
  }
  const recovery_hash = digest(code);
  const db = database();
  const account = await db.learners.findFirst({ where: { email, recovery_hash }, select: { id: true } });
  if (!account) return { message: 'The email or recovery code was incorrect.' };
  const password_hash = await hashPassword(password);
  const updated = await db.$transaction(async (tx) => {
    const result = await tx.learners.updateMany({
      where: { id: account.id, recovery_hash },
      data: { password_hash, recovery_hash: null },
    });
    if (!result.count) return false;
    await tx.learner_logins.deleteMany({ where: { learner_id: account.id } });
    return true;
  });
  return updated ? { success: true, message: 'Password reset. Sign in with your new password.' } :
    { message: 'The email or recovery code was incorrect.' };
}
