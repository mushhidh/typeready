import { cookies } from 'next/headers';
import { cache } from 'react';
import { atrCode } from './atr';
import { database } from './database';

export const aircraftCookie = 'typeready_aircraft';

export const selectedAircraft = cache(async () => {
  const preferred = (await cookies()).get(aircraftCookie)?.value;
  const db = database();
  const select = { id: true, code: true, name: true } as const;
  const chosen = preferred && /^[A-Z0-9][A-Z0-9-]{1,39}$/.test(preferred)
    ? await db.aircraft_types.findUnique({ where: { code: preferred }, select })
    : null;
  return chosen ?? db.aircraft_types.findUniqueOrThrow({ where: { code: atrCode }, select });
});
