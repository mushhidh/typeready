'use server';

import { redirect } from 'next/navigation';
import { hashPassword, verifyPassword } from '../../../lib/credentials';
import { database } from '../../../lib/database';
import { clearGuestCookie, endAccountLogin, guestEmail, setAccountLogin, signedInLearner } from '../../../lib/study-learner';

function credentials(form: FormData) {
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const password = String(form.get('password') ?? '');
  return { email, password };
}

export async function register(form: FormData) {
  if (await signedInLearner()) redirect('/study/account');
  if (process.env.TYPEREADY_BETA_INVITE && form.get('invite') !== process.env.TYPEREADY_BETA_INVITE) {
    redirect('/study/account?message=invite');
  }
  const { email, password } = credentials(form);
  const name = String(form.get('name') ?? '').trim();
  if (!name || name.length > 80 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      email.endsWith('@typeready.invalid') || password.length < 12 || password.length > 128) {
    redirect('/study/account?message=invalid');
  }

  const password_hash = await hashPassword(password);
  const guest = await guestEmail();
  const db = database();
  let id: bigint;
  try {
    id = await db.$transaction(async (tx) => {
      if (guest) {
        const previous = await tx.learners.updateManyAndReturn({
          where: { email: guest, password_hash: null },
          data: { email, display_name: name, password_hash },
          select: { id: true },
        });
        if (previous.length) return previous[0].id;
      }
      const learner = await tx.learners.create({ data: { email, display_name: name, password_hash }, select: { id: true } });
      return learner.id;
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
      redirect('/study/account?message=existing');
    }
    throw error;
  }
  await setAccountLogin(id);
  await clearGuestCookie();
  redirect('/study/account');
}

export async function signIn(form: FormData) {
  if (await signedInLearner()) redirect('/study/account');
  const { email, password } = credentials(form);
  if (!email || email.length > 254 || password.length > 128) redirect('/study/account?message=failed');
  const learner = await database().learners.findUnique({
    where: { email }, select: { id: true, password_hash: true },
  });
  if (!(await verifyPassword(password, learner?.password_hash)) || !learner) redirect('/study/account?message=failed');
  if (!(await setAccountLogin(learner.id, learner.password_hash ?? undefined))) redirect('/study/account?message=failed');
  redirect('/study/account');
}

export async function signOut() {
  await endAccountLogin();
  redirect('/study/account');
}
