'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { reviewImport } from './actions';
import type { ImportState } from './state';

function bankName(file: File | null) {
  return file ? file.name.replace(/\.(csv|xlsx|txt|pdf)$/i, '').trim().slice(0, 140) : '';
}

export default function ImportForm({ systems, bank }: { systems: string[]; bank: 'aircraft' | 'regulations' }) {
  const [duplicates, setDuplicates] = useState('review');
  const [source, setSource] = useState('');
  const [system, setSystem] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [state, submit, pending] = useActionState(
    (previous: ImportState, form: FormData) => {
      if (file) form.set('file', file);
      form.set('source', source);
      form.set('duplicates', duplicates);
      form.set('bank', bank);
      form.set('system', system);
      if (file && file.size > 20 * 1024 * 1024) return Promise.resolve({ message: 'Choose a file up to 20 MB.' });
      return reviewImport({ fingerprint: previous.fingerprint }, form);
    },
    {},
  );
  return (
    <form action={submit} className="panel field-stack">
      {bank === 'regulations' && <p>Leave Aircraft types blank. Use the System column for the regulation topic.</p>}
      {bank === 'regulations' && <label>Jurisdiction or issuing authority (optional)
        <input name="authority" maxLength={120} placeholder="e.g. ICAO" />
      </label>}
      <label>Question bank file (up to 20 MB)
        <input name="file" type="file" accept=".csv,.xlsx,.txt,.pdf" onChange={(event) => {
          const selected = event.target.files?.[0] ?? null;
          if (!source.trim() || source === bankName(file)) setSource(bankName(selected));
          setFile(selected);
        }} />
      </label>
      <label>Question Bank Name
        <input name="source" value={source} onChange={(event) => setSource(event.target.value)}
          placeholder="Filled from the filename" required maxLength={140} />
      </label>
      <label>Topic for numbered PDFs{bank === 'regulations'
        ? <input value={system} onChange={event => setSystem(event.target.value)} maxLength={120} />
        : <select name="system" value={system} onChange={(event) => setSystem(event.target.value)}><option value="">Choose if needed</option>
          {systems.map((name) => <option key={name}>{name}</option>)}</select>}</label>
      <label>Duplicate records in the file<select value={duplicates} onChange={(event) => setDuplicates(event.target.value)}>
        <option value="review">Show duplicates and pause</option>
        <option value="first">Keep the first occurrence</option>
        <option value="last">Keep the last occurrence</option>
      </select></label>
      {file && <p>Selected file: {file.name}</p>}
      <button className="button" name="intent" value="preview" disabled={pending}>Preview import</button>
      {pending && <p role="status">Processing your question bank…</p>}
      {state.message && <p role="status">{state.message}</p>}
      {!!state.issues?.length && <section>
        <h2>Records needing correction ({state.issues.length})</h2>
        <ul className="missed-list">{state.issues.map(issue => <li key={issue}>{issue}</li>)}</ul>
      </section>}
      {Boolean(state.imported) && <p><Link href={state.regulations ? "/questions/regulations" : "/questions?status=draft"}>Open imported drafts</Link> to review and publish them.</p>}
      {!!state.duplicates?.length && <div className="field-stack">
        <h2>Duplicate records ({state.duplicates.length})</h2>
        {state.duplicates.map(({ kept, skipped, reason, keptQuestion, skippedQuestion }) =>
          <details key={skipped}><summary>{reason} · Records {Math.min(kept, skipped)} and {Math.max(kept, skipped)}</summary>
            {([[kept, keptQuestion], [skipped, skippedQuestion]] as const).map(([record, question]) => <div key={record}>
              <p><strong>Record {record} · {question.qid}</strong></p><p>{question.prompt}</p>
              <ol type="A">{question.options.map((option) => <li key={option.text}>{option.text}{option.correct && ' (correct)'}</li>)}</ol>
            </div>)}
          </details>)}
      </div>}
      {state.sample && (
        <ul className="missed-list">
          {state.sample.map(({ qid, system, prompt }) => <li key={qid}><strong>{system} · QID {qid}</strong> {prompt}</li>)}
        </ul>
      )}
      {state.fingerprint && <button className="button" name="intent" value={state.issues?.length ? 'apply-valid' : 'apply'} disabled={pending}>
        {state.issues?.length ? 'Import valid drafts and skip ' + state.issues.length + ' invalid records' : 'Import as drafts'}
      </button>}
    </form>
  );
}
