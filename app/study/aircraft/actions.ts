'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { aircraftCookie } from '../../../lib/aircraft';
import { appPath, secureCookies } from '../../../lib/app-path';
import { database } from '../../../lib/database';

export async function chooseAircraft(form: FormData) {
  const code = form.get('aircraft');
  if (typeof code !== 'string' || !/^[A-Z0-9][A-Z0-9-]{1,39}$/.test(code)) redirect('/study/aircraft');
  const exists = await database().aircraft_types.findUnique({ where: { code }, select: { id: true } });
  if (!exists) redirect('/study/aircraft');
  (await cookies()).set(aircraftCookie, code, {
    path: appPath('/'), maxAge: 60 * 60 * 24 * 365, sameSite: 'lax', httpOnly: true,
    secure: secureCookies,
  });
  redirect('/study/readiness');
}
