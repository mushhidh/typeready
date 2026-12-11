import Link from 'next/link';
import { notFound } from 'next/navigation';
import { parseId } from '../../../../lib/atr';
import { appPath } from '../../../../lib/app-path';
import { pdfPage } from '../../../../lib/document-format';
import { viewableDocument } from '../../../../lib/technical-documents';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> };

export default async function DocumentPage({ params, searchParams }: Props) {
  const id = parseId((await params).id);
  if (id === null) notFound();
  const document = await viewableDocument(id);
  if (!document) notFound();
  const page = pdfPage((await searchParams).page, document.page_count) ?? 1;
  const url = appPath(`/study/documents/${id}/file#page=${page}`);

  return (
    <main className="shell bank">
      <Link href="/study/documents">Back to the document library</Link>
      <p className="eyebrow">{document.document_type} · Rev {document.revision}{document.archived_at && ' · Archived'}</p>
      <h1>{document.title}</h1>
      <p>{document.technical_document_aircraft.map((entry) => entry.aircraft_types.name).join(', ')}
        {document.effective_on && ` · Effective ${document.effective_on.toISOString().slice(0, 10)}`}
      </p>
      <form className="filters">
        <label>PDF page
          <input type="number" name="page" min={1} max={document.page_count} defaultValue={page} required />
        </label>
        <button className="button">Go to page</button>
        <a className="button secondary-button" href={url} target="_blank" rel="noopener">Open PDF at page {page}</a>
      </form>
      <iframe className="document-viewer" src={url} title={`${document.title}, revision ${document.revision}, PDF page ${page}`} />
    </main>
  );
}
