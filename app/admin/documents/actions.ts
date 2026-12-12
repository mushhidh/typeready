'use server';

import { notFound, redirect } from 'next/navigation';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';

export async function manageDocument(form: FormData) {
  const id = parseId(form.get('document'));
  const intent = form.get('intent');
  if (id === null || !(await isLocalEditor())) notFound();
  const db = database();
  if (intent === 'rename') {
    const title = String(form.get('title') ?? '').trim();
    if (!title || title.length > 160 || title.includes('\0')) redirect('/admin/documents?notice=name');
    try {
      const updated = await db.technical_documents.updateMany({ where: { id }, data: { title } });
      if (!updated.count) notFound();
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') {
        redirect('/admin/documents?notice=exists');
      }
      throw error;
    }
    redirect('/admin/documents?notice=renamed');
  }
  if (intent === 'applicability') {
    const aircraftId = parseId(form.get('aircraft'));
    if (!aircraftId || !await db.aircraft_types.findUnique({ where: { id: aircraftId }, select: { id: true } })) {
      redirect('/admin/documents?notice=invalid');
    }
    if (!await db.technical_documents.findUnique({ where: { id }, select: { id: true } })) notFound();
    await db.technical_document_aircraft.createMany({
      data: [{ document_id: id, aircraft_id: aircraftId }], skipDuplicates: true,
    });
  } else {
    if (intent !== 'share' && intent !== 'staff' && intent !== 'archive' && intent !== 'restore') notFound();
    const updated = await db.technical_documents.updateMany({
      where: { id },
      data: intent === 'archive' || intent === 'restore'
        ? { archived_at: intent === 'archive' ? new Date() : null }
        : { learner_access: intent === 'share' },
    });
    if (!updated.count) notFound();
  }
  redirect('/admin/documents?notice=saved');
}
