'use server';

import { revalidatePath } from 'next/cache';
import { createHash, randomBytes } from 'node:crypto';
import { notFound } from 'next/navigation';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { signedInLearner } from '../../../lib/study-learner';

type UserActionState = { message?: string; code?: string };

export async function manageUser(_: UserActionState, form: FormData): Promise<UserActionState> {
  const actor = await signedInLearner();
  if (!actor?.is_admin) notFound();
  const id = parseId(form.get('user'));
  const action = form.get('action');
  if (!id || id === actor.id) return { message: 'Choose another registered user.' };
  const result = await database().$transaction(async tx => {
    // Lock both accounts in a stable order so two admins cannot disable each other simultaneously.
    const accounts = await tx.$queryRaw<{ id: bigint; is_admin: boolean; is_suspended: boolean }[]>`
      SELECT id, is_admin, is_suspended FROM learners
      WHERE id IN (${actor.id}, ${id}) AND password_hash IS NOT NULL ORDER BY id FOR UPDATE
    `;
    const admin = accounts.find(row => row.id === actor.id);
    const target = accounts.find(row => row.id === id);
    if (!admin?.is_admin || admin.is_suspended || !target) return 'Account unavailable. Refresh the page.';
    if (action === 'reset-code') {
      if (target.is_suspended) return 'Restore access before generating a reset code.';
      const code = randomBytes(24).toString('hex');
      const recovery_hash = createHash('sha256').update(code).digest('hex');
      await tx.learners.update({ where: { id }, data: { recovery_hash } });
      return { code };
    }
    let message: string;
    if (action === 'logout') {
      message = 'All sessions signed out.';
    } else if (action === 'suspend' || action === 'restore') {
      const suspend = action === 'suspend';
      if (target.is_suspended === suspend) return 'Account status already updated.';
      await tx.learners.update({ where: { id }, data: { is_suspended: suspend } });
      message = suspend ? 'Account suspended and signed out.' : 'Account restored.';
    } else if (action === 'promote' || action === 'demote') {
      const promote = action === 'promote';
      if (target.is_suspended || target.is_admin === promote) return 'Account changed. Refresh the page.';
      await tx.learners.update({ where: { id }, data: { is_admin: promote } });
      message = 'Role updated. The user must sign in again.';
    } else {
      return 'Choose a valid action.';
    }
    await tx.learner_logins.deleteMany({ where: { learner_id: id } });
    return message;
  });
  revalidatePath('/admin/users');
  return typeof result === 'string' ? { message: result } : result;
}
