'use client';

import { useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { documentTitleFromFilename, documentTypeFromFilename, documentTypes, maxDocumentBatch, maxPdfBytes } from '../../../lib/document-format';

type Aircraft = { id: string; name: string };

function UploadRow({ id, number, aircraft, current, onRemove }: {
  id: number; number: number; aircraft: Aircraft[]; current: string; onRemove?: () => void;
}) {
  const [title, setTitle] = useState('');
  const [suggested, setSuggested] = useState('');
  const [scope, setScope] = useState('system');
  const [type, setType] = useState<string>('Other');
  const field = (name: string) => name + '-' + id;
  return <fieldset className="field-stack upload-document-row">
    <legend>Document {number}</legend>
    <input type="hidden" name="row" value={id} />
    {onRemove && <button type="button" className="icon-button upload-remove" aria-label={'Remove document ' + number}
      onClick={onRemove}><X size={17} aria-hidden="true" /></button>}
    <label>Choose PDF
      <input name={field('pdf')} type="file" accept=".pdf,application/pdf" required onChange={event => {
        const filename = event.target.files?.[0]?.name;
        const next = filename ? documentTitleFromFilename(filename) : '';
        if (!title.trim() || title === suggested) setTitle(next);
        setSuggested(next);
        if (filename) {
          setType(documentTypeFromFilename(filename));
          if (/\bMCAR\b/i.test(filename.replace(/_/g, ' '))) setScope('regulation');
        }
      }} />
    </label>
    <label>Document name<input name={field('title')} maxLength={160} value={title} onChange={event => setTitle(event.target.value)} /></label>
    <div className="study-links upload-scope" role="group" aria-label={'Scope for document ' + number}>
      <label className="inline-choice"><input type="radio" name={field('scope')} value="system" checked={scope === 'system'} onChange={() => setScope('system')} /> System</label>
      <label className="inline-choice"><input type="radio" name={field('scope')} value="regulation" checked={scope === 'regulation'} onChange={() => setScope('regulation')} /> Regulation</label>
    </div>
    {scope === 'system' && <>
      <label>Document type<select name={field('type')} value={type} onChange={event => setType(event.target.value)}>
        {documentTypes.map(kind => <option key={kind}>{kind}</option>)}
      </select></label>
      <fieldset className="field-stack"><legend>Applicable aircraft</legend>
        {aircraft.map(variant => <label className="inline-choice" key={variant.id}>
          <input type="checkbox" name={field('aircraft')} value={variant.id} defaultChecked={variant.id === current} /> {variant.name}
        </label>)}
      </fieldset>
    </>}
  </fieldset>;
}

export default function UploadFile({ action, aircraft, current }: { action: string; aircraft: Aircraft[]; current: string }) {
  const [rows, setRows] = useState([0]);
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);
  const sequence = useRef(1);
  return <form action={action} method="post" encType="multipart/form-data" className="panel field-stack" onSubmit={event => {
    const values = new FormData(event.currentTarget);
    const bytes = rows.reduce((sum, id) => {
      const file = values.get('pdf-' + id);
      return sum + (file instanceof File ? file.size : 0);
    }, 0);
    if (bytes > maxPdfBytes || uploading) {
      event.preventDefault();
      if (bytes > maxPdfBytes) setError('The batch exceeds 100 MB. Remove a document and upload it separately.');
      return;
    }
    setError('');
    setUploading(true);
  }}>
    <h2>Upload documents</h2>
    <p className="muted">Up to 10 PDFs and 100 MB total. Revision and effective date are detected when available.</p>
    {rows.map((id, index) => <UploadRow key={id} id={id} number={index + 1} aircraft={aircraft} current={current}
      onRemove={rows.length > 1 ? () => setRows(rows.filter(row => row !== id)) : undefined} />)}
    <button type="button" className="button secondary-button" disabled={rows.length >= maxDocumentBatch || uploading}
      onClick={() => { const id = sequence.current++; setRows(previous => [...previous, id]); }}>
      <Plus size={16} aria-hidden="true" /> Add another file
    </button>
    <label className="inline-choice"><input type="checkbox" name="authorized" value="yes" required /> I am authorized to store and use these copies.</label>
    {error && <p role="alert">{error}</p>}
    <button className="button" disabled={uploading}>{uploading ? 'Uploading documents…' : 'Upload all documents'}</button>
  </form>;
}
