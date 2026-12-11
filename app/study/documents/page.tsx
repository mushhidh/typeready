import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { documentTypes } from '../../../lib/document-format';
import { documentAccess } from '../../../lib/technical-documents';

export default async function Documents({ searchParams }: { searchParams: Promise<{ q?: string; type?: string }> }) {
  const [access, aircraft, filters] = await Promise.all([documentAccess(), selectedAircraft(), searchParams]);
  const query = typeof filters.q === 'string' ? filters.q.trim().slice(0, 160) : '';
  const type = documentTypes.find((kind) => kind === filters.type);
  const documents = access.editor || access.learner ? await database().technical_documents.findMany({
    where: {
      archived_at: null,
      ...(access.editor ? {} : { learner_access: true }),
      technical_document_aircraft: { some: { aircraft_id: aircraft.id } },
      ...(query ? { OR: [{ title: { contains: query, mode: 'insensitive' } }, { revision: { contains: query, mode: 'insensitive' } }] } : {}),
      ...(type ? { document_type: type } : {}),
    },
    orderBy: [{ title: 'asc' }, { uploaded_at: 'desc' }],
    select: { id: true, title: true, document_type: true, revision: true, page_count: true, effective_on: true },
  }) : [];
  return (
    <main className="shell bank">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Technical Document Library</h1>
      {access.editor && <p><Link href="/admin/documents">Manage manuals</Link></p>}
      {access.learner || access.editor ? (
        <>
          <form className="filters">
            <label>Title or revision<input name="q" defaultValue={query} /></label>
            <label>Document type<select name="type" defaultValue={type ?? ''}>
              <option value="">All types</option>
              {documentTypes.map((kind) => <option key={kind}>{kind}</option>)}
            </select></label>
            <button className="button">Filter</button>
          </form>
          {documents.length ? (
            <ul className="question-list">
              {documents.map((document) => (
                <li className="panel" key={String(document.id)}>
                  <h2><Link href={`/study/documents/${document.id}`}>{document.title}</Link></h2>
                  <p>{document.document_type} · Rev {document.revision} · {document.page_count} pages
                    {document.effective_on && ` · Effective ${document.effective_on.toISOString().slice(0, 10)}`}
                  </p>
                </li>
              ))}
            </ul>
          ) : <p className="panel">No manuals match this aircraft and filter.</p>}
        </>
      ) : <p className="panel"><Link href="/study/account">Sign in</Link> to view authorized manuals.</p>}
    </main>
  );
}
