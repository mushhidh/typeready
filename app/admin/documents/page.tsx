import Link from 'next/link';
import { notFound } from 'next/navigation';
import { selectedAircraft } from '../../../lib/aircraft';
import { appPath } from '../../../lib/app-path';
import { database } from '../../../lib/database';
import { documentTypes } from '../../../lib/document-format';
import { isLocalEditor } from '../../../lib/local-access';
import { manageDocument } from './actions';

const notices: Record<string, string> = {
  uploaded: 'Manual uploaded as staff only. Open it to check the revision and page numbering.',
  saved: 'Document settings updated.',
  size: 'Choose a PDF up to 100 MB.',
  invalid: 'Enter the document metadata, choose at least one variant, and confirm authorization.',
  pdf: 'The file could not be opened as a readable, unencrypted PDF.',
  exists: 'This PDF or document revision is already in the library.',
};

export default async function DocumentAdmin({ searchParams }: { searchParams: Promise<{ notice?: string }> }) {
  if (!(await isLocalEditor())) notFound();
  const { notice } = await searchParams;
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
      {notice && Object.hasOwn(notices, notice) && <p className="panel" role="status">{notices[notice]}</p>}
      <form action={appPath('/admin/documents/upload')} method="post" encType="multipart/form-data" className="panel field-stack">
        <h2>Upload a manual revision</h2>
        <label>Title<input name="title" maxLength={160} required /></label>
        <label>Document type<select name="type" defaultValue="FCOM">{documentTypes.map((type) => <option key={type}>{type}</option>)}</select></label>
        <label>Revision<input name="revision" maxLength={80} required /></label>
        <label>Effective date<input name="effective" type="date" /></label>
        <fieldset className="field-stack">
          <legend>Applicable aircraft</legend>
          {aircraft.map((variant) => <label className="inline-choice" key={String(variant.id)}>
            <input type="checkbox" name="aircraft" value={String(variant.id)} defaultChecked={variant.id === current.id} /> {variant.name}
          </label>)}
        </fieldset>
        <label>PDF file (up to 100 MB)<input name="pdf" type="file" accept=".pdf,application/pdf" required /></label>
        <label className="inline-choice"><input type="checkbox" name="authorized" value="yes" required /> I am authorized to store and use this copy.</label>
        <button className="button">Upload PDF</button>
      </form>
      <section className="study-history">
        <h2>Stored revisions</h2>
        {documents.length ? (
          <ul className="question-list">
            {documents.map((document) => {
              const missing = aircraft.filter((variant) => !document.technical_document_aircraft.some((entry) => entry.aircraft_id === variant.id));
              return (
                <li className="panel" key={String(document.id)}>
                  <h3><Link href={`/study/documents/${document.id}`}>{document.title}</Link></h3>
                  <p>{document.document_type} · Rev {document.revision} · {document.page_count} pages · {
                    document.archived_at ? 'Archived' : document.learner_access ? 'Available to signed-in learners' : 'Staff only'
                  }</p>
                  <p>{document.technical_document_aircraft.map((entry) => entry.aircraft_types.name).join(', ')}</p>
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
