'use server';

import { notFound, redirect } from 'next/navigation';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';

const path = '/admin/aircraft';

export async function addAircraftCatalogEntry(form: FormData) {
  if (!(await isLocalEditor())) notFound();
  const kind = form.get('kind');
  const name = String(form.get('name') ?? '').trim();
  const parent = parseId(form.get('parent'));
  const code = String(form.get('code') ?? '').trim().toUpperCase();
  if (!name || name.length > 100) redirect(`${path}?notice=invalid`);
  const db = database();
  let count = 0;
  try {
    switch (kind) {
      case 'manufacturer':
        ({ count } = await db.aircraft_manufacturers.createMany({ data: [{ name }], skipDuplicates: true }));
        break;
      case 'family':
        if (parent !== null) ({ count } = await db.aircraft_families.createMany({
          data: [{ name, manufacturer_id: parent }], skipDuplicates: true,
        }));
        break;
      case 'variant':
        if (parent !== null && /^[A-Z0-9][A-Z0-9-]{1,39}$/.test(code)) ({ count } = await db.aircraft_types.createMany({
          data: [{ name, code, family_id: parent }], skipDuplicates: true,
        }));
        break;
      case 'system':
        if (parent !== null) ({ count } = await db.subjects.createMany({
          data: [{ name, aircraft_id: parent }], skipDuplicates: true,
        }));
        break;
      default:
        redirect(`${path}?notice=invalid`);
    }
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2003') redirect(`${path}?notice=invalid`);
    throw error;
  }
  redirect(`${path}?notice=${count ? 'saved' : 'unchanged'}`);
}
