import { createHash } from 'node:crypto';
import { PDFDocument } from 'pdf-lib';
import { NextResponse } from 'next/server';
import { parseId } from '../../../../lib/atr';
import { appPath } from '../../../../lib/app-path';
import { database } from '../../../../lib/database';
import { documentTitleFromFilename, documentTypes, maxDocumentBatch, maxPdfBytes } from '../../../../lib/document-format';
import type { Prisma } from '../../../../generated/prisma/client';
import { detectDocumentMetadata } from '../../../../lib/document-metadata';
import { isLocalEditor } from '../../../../lib/local-access';

export const runtime = 'nodejs';

function uploadResult(notice: string, row?: number) {
  const query = new URLSearchParams({ notice });
  if (row) query.set('row', String(row));
  return new NextResponse(null, { status: 303, headers: { Location: appPath('/admin/documents?' + query) } });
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
  const db = database();
  const ids = form.getAll('row');
  const legacy = !ids.length && form.has('pdf');
  if (ids.length > maxDocumentBatch || (!ids.length && !legacy) || new Set(ids).size !== ids.length
    || ids.some(id => typeof id !== 'string' || !/^\d{1,6}$/.test(id))) return uploadResult('count');
  if (form.get('authorized') !== 'yes') return uploadResult('invalid');
  const rows = legacy ? [''] : ids.map(id => '-' + id);
  const aircraftIds = new Set((await db.aircraft_types.findMany({ select: { id: true } })).map(variant => variant.id));
  const documents: Prisma.technical_documentsCreateInput[] = [];
  let total = 0;
  for (const [index, suffix] of rows.entries()) {
    const row = index + 1;
    const file = form.get('pdf' + suffix);
    if (!(file instanceof File) || file.size < 1 || (total += file.size) > maxPdfBytes) return uploadResult('size', row);
    const title = String(form.get('title' + suffix) ?? '').trim() || documentTitleFromFilename(file.name) || 'Untitled PDF';
    if (title.length > 160 || title.includes('\0')) return uploadResult('name', row);
    const scope = legacy ? (form.get('regulations') === 'yes' ? 'regulation' : 'system') : form.get('scope' + suffix);
    if (scope !== 'regulation' && scope !== 'system') return uploadResult('invalid', row);
    const type = scope === 'regulation' && !legacy ? 'Other' : documentTypes.find(kind => kind === form.get('type' + suffix));
    const aircraft = scope === 'regulation' ? [] : [...new Set(form.getAll('aircraft' + suffix).map(parseId))];
    if (!type || (scope === 'system' && (!aircraft.length || aircraft.some(id => id === null || !aircraftIds.has(id))))) {
      return uploadResult('invalid', row);
    }
    const bytes = Buffer.from(await file.arrayBuffer());
    let pages: number;
    let metadata: string[];
    try {
      if (bytes.toString('ascii', 0, 5) !== '%PDF-') return uploadResult('pdf', row);
      const pdf = await PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: true });
      pages = pdf.getPageCount();
      metadata = [pdf.getTitle() ?? '', pdf.getSubject() ?? '', pdf.getKeywords() ?? ''];
      if (!pages) return uploadResult('pdf', row);
    } catch {
      return uploadResult('pdf', row);
    }
    const cleaned = (file.name.split(/[\\/]/).pop() ?? '').replace(/[\u0000-\u001f\u007f]/g, '');
    const filename = Array.from(cleaned).slice(0, 200).join('') || 'manual.pdf';
    const { revision, effective } = await detectDocumentMetadata(bytes, filename, metadata);
    documents.push({
      title, revision, document_type: type, effective_on: effective, original_filename: filename,
      page_count: pages, byte_length: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
      technical_document_files: { create: { pdf: bytes } },
      technical_document_aircraft: aircraft.length ? { createMany: { data: aircraft.map(id => ({ aircraft_id: id! })) } } : undefined,
    });
  }
  let saving = 0;
  try {
    await db.$transaction(async tx => {
      for (const data of documents) {
        saving++;
        await tx.technical_documents.create({ data, select: { id: true } });
      }
    }, { timeout: 120000 });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') return uploadResult('exists', saving);
    throw error;
  }
  return uploadResult(documents.length === 1 ? 'uploaded' : 'batch');
}
