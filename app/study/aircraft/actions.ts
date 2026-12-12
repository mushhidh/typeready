'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { aircraftCookie } from '../../../lib/aircraft';
import { appPath, secureCookies } from '../../../lib/app-path';
import { database } from '../../../lib/database';

export async function chooseAircraft(form: FormData) {
  const code = form.get('aircraft');
  const profile = form.get('returnTo') === 'profile';
  const invalid = profile ? '/study/account?message=aircraft-invalid' : '/study/aircraft';
  if (typeof code !== 'string' || !/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(code)) redirect(invalid);
  const exists = await database().aircraft_types.findUnique({ where: { code }, select: { id: true } });
  if (!exists) redirect(invalid);
  (await cookies()).set(aircraftCookie, code, {
    path: appPath('/'), maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true,
    secure: secureCookies,
  });
  redirect(profile ? '/study/account?message=aircraft-saved' : '/study/readiness');
}
