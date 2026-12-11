import { createHash, randomBytes } from 'node:crypto';
import { cookies } from 'next/headers';
import { database } from './database';
import { appPath, secureCookies } from './app-path';

const cookieName = 'typeready_learner';
const accountCookie = 'typeready_account';
const validToken = /^[a-f0-9]{64}$/;
const loginDuration = 60 * 60 * 24 * 30;

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function localEmail(token: string) {
  return `study-${tokenHash(token)}@typeready.invalid`;
}

export async function guestEmail() {
  const token = (await cookies()).get(cookieName)?.value;
  return token && validToken.test(token) ? localEmail(token) : null;
}

export async function signedInLearner() {
  const token = (await cookies()).get(accountCookie)?.value;
  if (!token || !validToken.test(token)) return null;
  const login = await database().learner_logins.findFirst({
    where: { token_hash: tokenHash(token), expires_at: { gt: new Date() }, learners: { is_suspended: false } },
    select: { learners: { select: { id: true, email: true, display_name: true, is_admin: true, recovery_hash: true } } },
  });
  return login?.learners ?? null;
}

export async function learnerEmail() {
  return (await signedInLearner())?.email ?? await guestEmail();
}

export async function setAccountLogin(learnerId: bigint, verifiedPassword?: string) {
  const token = randomBytes(32).toString('hex');
  const saved = await database().$transaction(async (tx) => {
    const [learner] = await tx.$queryRaw<{ password_hash: string | null }[]>`
      SELECT password_hash FROM learners WHERE id = ${learnerId} AND NOT is_suspended FOR UPDATE
    `;
    if (!learner || (verifiedPassword && verifiedPassword !== learner.password_hash)) return false;
    await tx.$executeRaw`
      INSERT INTO learner_logins (token_hash, learner_id, expires_at)
      VALUES (${tokenHash(token)}, ${learnerId}, clock_timestamp() + make_interval(secs => ${loginDuration}::integer))
    `;
    return true;
  });
  if (!saved) return false;
  (await cookies()).set(accountCookie, token, {
    httpOnly: true, sameSite: 'lax', secure: secureCookies, path: appPath('/'), maxAge: loginDuration,
  });
  return true;
}

export async function endAccountLogin() {
  const jar = await cookies();
  const token = jar.get(accountCookie)?.value;
  if (token && validToken.test(token)) {
    await database().learner_logins.deleteMany({ where: { token_hash: tokenHash(token) } });
  }
  jar.set(accountCookie, '', { path: appPath('/'), maxAge: 0 });
}

export async function clearGuestCookie() {
  (await cookies()).set(cookieName, '', { path: appPath('/study'), maxAge: 0 });
}

export async function studyLearner() {
  const db = database();
  const email = await learnerEmail();
  const existing = email && await db.learners.findUnique({ where: { email } });
  if (existing) return existing;

  const token = randomBytes(32).toString('hex');
  const learner = await db.learners.create({
    data: { email: localEmail(token), display_name: 'Local learner' },
  });
  (await cookies()).set(cookieName, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: secureCookies,
    path: appPath('/study'),
    maxAge: 60 * 60 * 24 * 365,
  });
  return learner;
}
