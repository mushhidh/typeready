import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { NextResponse } from 'next/server';
import { parseId } from '../../../../lib/atr';
import { appPath } from '../../../../lib/app-path';
import { database } from '../../../../lib/database';
import { documentTypes, maxPdfBytes } from '../../../../lib/document-format';
import { isLocalEditor } from '../../../../lib/local-access';

export const runtime = 'nodejs';

function uploadResult(notice: string) {
  return new NextResponse(null, { status: 303, headers: { Location: appPath(`/admin/documents?notice=${notice}`) } });
}

function sameOrigin(request: Request) {
  const origin = request.headers.get('origin');
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!(await isLocalEditor())) return new Response(null, { status: 404 });
  if (!sameOrigin(request)) return new Response(null, { status: 403 });
  const length = Number(request.headers.get('content-length'));
  if (!Number.isSafeInteger(length) || length < 1 || length > maxPdfBytes + 1024 * 1024) return uploadResult('size');
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data;')) return uploadResult('invalid');

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return uploadResult('invalid');
  }
  const file = form.get('pdf');
  const title = String(form.get('title') ?? '').trim();
  const revision = String(form.get('revision') ?? '').trim();
  const type = documentTypes.find((kind) => kind === form.get('type'));
  const aircraft = [...new Set(form.getAll('aircraft').map(parseId).filter((id) => id !== null))];
  const date = String(form.get('effective') ?? '');
  const effective = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? new Date(`${date}T00:00:00Z`) : null;
  if (!title || title.length > 160 || !revision || revision.length > 80 || !type || !aircraft.length ||
      (date && (!effective || Number.isNaN(effective.valueOf()) || !effective.toISOString().startsWith(`${date}T`))) ||
      form.get('authorized') !== 'yes') return uploadResult('invalid');
  if (!(file instanceof File) || file.size < 1 || file.size > maxPdfBytes) return uploadResult('size');

  const bytes = Buffer.from(await file.arrayBuffer());
  let pages: number;
  try {
    if (bytes.toString('ascii', 0, 5) !== '%PDF-') return uploadResult('pdf');
    const pdf = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
    pages = pdf.getPageCount();
    if (!pages) return uploadResult('pdf');
  } catch {
    return uploadResult('pdf');
  }

  const cleaned = (file.name.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f]/g, '');
  const filename = Array.from(cleaned).slice(0, 200).join('') || 'manual.pdf';
  const db = database();
  if (await db.aircraft_types.count({ where: { id: { in: aircraft } } }) !== aircraft.length) return uploadResult('invalid');
  try {
    await db.technical_documents.create({
      data: {
        title, revision, document_type: type, effective_on: effective, original_filename: filename,
        page_count: pages, byte_length: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
        technical_document_files: { create: { pdf: bytes } },
        technical_document_aircraft: { createMany: { data: aircraft.map((id) => ({ aircraft_id: id })) } },
      },
      select: { id: true },
    });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return uploadResult('exists');
    throw error;
  }
  return uploadResult('uploaded');
}
