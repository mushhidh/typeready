import { PDFDocument } from 'pdf-lib';
import { parseId } from '../../../../../lib/atr';
import { database } from '../../../../../lib/database';
import { pdfPages, pdfRange } from '../../../../../lib/document-format';
import { viewableDocument } from '../../../../../lib/technical-documents';

export const runtime = 'nodejs';

type Context = { params: Promise<{ id: string }> };
const sliceSize = 2 * 1024 * 1024;

async function respond(request: Request, { params }: Context, head = false) {
  const id = parseId((await params).id);
  const document = id === null ? null : await viewableDocument(id);
  if (!document) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });

  const query = new URL(request.url).searchParams;
  const requested = query.get('page');
  const pages = requested === null ? null : pdfPages(requested, document.page_count);
  if (requested !== null && pages === null) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });

  let pagePdf: Uint8Array<ArrayBuffer> | null = null;
  if (pages) {
    const [file] = await database().$queryRaw<{ pdf: Uint8Array }[]>`
      SELECT pdf FROM technical_document_files WHERE document_id = ${document.id}
    `;
    if (!file) return new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } });
    const source = await PDFDocument.load(file.pdf, { updateMetadata: false });
    const output = await PDFDocument.create();
    const referenced = await output.copyPages(source, pages.map(page => page - 1));
    for (const page of referenced) output.addPage(page);
    output.setTitle(document.title + ' · PDF ' + (pages.length === 1 ? 'page ' : 'pages ') + pages.join(', '));
    pagePdf = new Uint8Array(await output.save());
  }
  const size = pagePdf?.byteLength ?? document.byte_length;
  const bytes = pdfRange(request.headers.get('range'), size);
  const headers = new Headers({
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'private, no-store',
    'Content-Type': 'application/pdf',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Content-Security-Policy': "frame-ancestors 'self'",
    'X-Content-Type-Options': 'nosniff',
  });
  if (!bytes) {
    headers.set('Content-Range', `bytes */${size}`);
    return new Response(null, { status: 416, headers });
  }
  const filename = pages === null ? document.original_filename
    : document.original_filename.replace(/\.pdf$/i, '') + (pages.length === 1 ? '-page-' + pages[0] : '-selected-pages') + '.pdf';
  const original = encodeURIComponent(filename).replace(/'/g, '%27');
  const disposition = query.get('download') === '1' ? 'attachment' : 'inline';
  headers.set('Content-Disposition', `${disposition}; filename="manual.pdf"; filename*=UTF-8''${original}`);
  if (bytes.partial) headers.set('Content-Range', `bytes ${bytes.from}-${bytes.to}/${size}`);
  headers.set('Content-Length', String(bytes.to - bytes.from + 1));
  const status = bytes.partial ? 206 : 200;
  if (head) return new Response(null, { status, headers });
  if (pagePdf) return new Response(bytes.partial ? pagePdf.subarray(bytes.from, bytes.to + 1) : pagePdf, { status, headers });

  let offset = bytes.from;
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const length = Math.min(sliceSize, bytes.to - offset + 1);
      const [row] = await database().$queryRaw<{ data: Uint8Array }[]>`
        SELECT substring(pdf FROM ${offset + 1}::integer FOR ${length}::integer) AS data
        FROM technical_document_files WHERE document_id = ${document.id}
      `;
      if (!row || row.data.length !== length) {
        controller.error(new Error('The requested PDF data is unavailable.'));
        return;
      }
      controller.enqueue(new Uint8Array(row.data));
      offset += length;
      if (offset > bytes.to) controller.close();
    },
  });
  return new Response(stream, { status, headers });
}

export function GET(request: Request, context: Context) {
  return respond(request, context);
}

export function HEAD(request: Request, context: Context) {
  return respond(request, context, true);
}
