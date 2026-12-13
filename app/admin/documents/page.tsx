import Link from 'next/link';
import { Download } from 'lucide-react';
import { notFound } from 'next/navigation';
import { selectedAircraft } from '../../../lib/aircraft';
import { appPath } from '../../../lib/app-path';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { manageDocument } from './actions';
import UploadFile from './upload-file';

const notices: Record<string, string> = {
  uploaded: 'Manual uploaded as staff only. Open it to check the revision and page numbering.',
  batch: 'Documents uploaded as staff only. Open them to check revision and page numbering.',
  saved: 'Document settings updated.',
  renamed: 'Document name updated.',
  name: 'Enter a document name up to 160 characters.',
  size: 'Choose nonempty PDFs up to 100 MB total.',
  count: 'Choose between 1 and 10 PDFs.',
  invalid: 'Choose a document type and its applicability, then confirm authorization.',
  pdf: 'The file could not be opened as a readable, unencrypted PDF.',
  exists: 'This PDF or document revision is already in the library.',
};

export default async function DocumentAdmin({ searchParams }: { searchParams: Promise<{ notice?: string; row?: string }> }) {
  if (!(await isLocalEditor())) notFound();
  const { notice, row } = await searchParams;
  const db = database();
  const [aircraft, current, documents] = await Promise.all([
    db.aircraft_types.findMany({ orderBy: { name: 'asc' }, select: { id: true, name: true } }),
    selectedAircraft(),
    db.technical_documents.findMany({
      orderBy: [{ title: 'asc' }, { uploaded_at: 'desc' }],
      include: { technical_document_aircraft: { include: { aircraft_types: { select: { name: true } } } } },
    }),
  ]);
  return (
    <main className="shell bank">
      <nav className="study-links" aria-label="Document navigation">
        <Link href="/study/documents">Learner library</Link>
        <Link href="/questions">Question bank</Link>
      </nav>
      <h1>Manage technical documents</h1>
      {notice && Object.hasOwn(notices, notice) && <p className="panel" role="status">
        {typeof row === 'string' && /^(?:[1-9]|10)$/.test(row) && <strong>Document {row} · </strong>}{notices[notice]}
      </p>}
      <UploadFile action={appPath('/admin/documents/upload')}
        aircraft={aircraft.map(variant => ({ id: String(variant.id), name: variant.name }))} current={String(current.id)} />
      <section className="study-history">
        <h2>Stored revisions</h2>
        {documents.length ? (
          <ul className="question-list">
            {documents.map((document) => {
              const missing = aircraft.filter((variant) => !document.technical_document_aircraft.some((entry) => entry.aircraft_id === variant.id));
              return (
                <li className="panel" key={String(document.id)}>
                  <div className="admin-document-heading">
                    <h3><Link href={`/study/documents/${document.id}`}>{document.title}</Link></h3>
                    <a className="icon-button" href={appPath(`/study/documents/${document.id}/file?download=1`)}
                      download aria-label={`Download ${document.title}`} title="Download PDF">
                      <Download size={18} aria-hidden="true" />
                    </a>
                  </div>
                  <p>{document.document_type} · {document.revision === 'Unknown' ? 'Revision not detected' : 'Rev ' + document.revision}
                    {' · '}{document.effective_on ? 'Effective ' + document.effective_on.toISOString().slice(0, 10) : 'Effective date not detected'}
                    {' · '}{document.page_count} pages · {
                    document.archived_at ? 'Archived' : document.learner_access ? 'Available to signed-in learners' : 'Staff only'
                  }</p>
                  <p>{document.technical_document_aircraft.map((entry) => entry.aircraft_types.name).join(', ') || 'Aircraft independent'}</p>
                  <details>
                    <summary>Rename document</summary>
                    <form className="field-stack" action={manageDocument}>
                      <input type="hidden" name="document" value={String(document.id)} />
                      <label>Document name<input name="title" defaultValue={document.title} maxLength={160} required /></label>
                      <button className="button secondary-button" name="intent" value="rename">Save name</button>
                    </form>
                  </details>
                  <form className="study-links" action={manageDocument}>
                    <input type="hidden" name="document" value={String(document.id)} />
                    {!document.archived_at && <button className="button secondary-button" name="intent" value={document.learner_access ? 'staff' : 'share'}>
                      {document.learner_access ? 'Restrict to staff' : 'Allow signed-in learners'}
                    </button>}
                    <button className="button secondary-button" name="intent" value={document.archived_at ? 'restore' : 'archive'}>
                      {document.archived_at ? 'Restore revision' : 'Archive revision'}
                    </button>
                  </form>
                  {missing.length > 0 && (
                    <form className="study-picker" action={manageDocument}>
                      <input type="hidden" name="document" value={String(document.id)} />
                      <label htmlFor={`add-aircraft-${document.id}`}>Additional aircraft</label>
                      <select id={`add-aircraft-${document.id}`} name="aircraft" required>
                        {missing.map((variant) => <option key={String(variant.id)} value={String(variant.id)}>{variant.name}</option>)}
                      </select>
                      <button className="button secondary-button" name="intent" value="applicability">Add applicability</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        ) : <p>No manual revisions have been uploaded.</p>}
      </section>
    </main>
  );
}
