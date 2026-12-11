'use client';

import { Flag } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { reportQuestion } from './report-action';

export default function ReportButton({ session, question, reported }: {
  session: string; question: string; reported: boolean;
}) {
  const [state, setState] = useState(reported ? 'sent' : 'ready');
  const [note, setNote] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const sent = state === 'sent';
  const label = sent ? 'Reported to admins' : 'Report question';
  async function send(form: FormData) {
    setState('sending');
    try {
      if (await reportQuestion(session, question, String(form.get('note') ?? ''))) {
        dialog.current?.close();
        setState('sent');
      } else setState('failed');
    } catch {
      setState('failed');
    }
  }
  return <div className="question-report">
    <button type="button" className="icon-button" onClick={() => dialog.current?.showModal()} disabled={sent}
      aria-label={label} title={label} aria-haspopup="dialog">
      <Flag size={19} aria-hidden="true" fill={sent ? 'currentColor' : 'none'} />
    </button>
    <small role="status">{sent ? label : ''}</small>
    <dialog ref={dialog} className="panel delete-import-dialog question-report-dialog" aria-labelledby={title}
      onCancel={event => { if (state === 'sending') event.preventDefault(); }}>
      <form action={send} className="field-stack">
        <h2 id={title}>Report question</h2>
        <label>Notes for admins (optional)
          <textarea name="note" rows={4} maxLength={1000} placeholder="What should we check?"
            value={note} onChange={event => setNote(event.target.value)} readOnly={state === 'sending'} />
        </label>
        {state === 'failed' && <p role="alert">Couldn’t send your report. Please try again.</p>}
        <div className="study-links">
          <button type="button" className="button secondary-button" disabled={state === 'sending'}
            onClick={() => dialog.current?.close()}>Cancel</button>
          <button className="button" disabled={state === 'sending'}>{state === 'sending' ? 'Sending…' : 'Send report'}</button>
        </div>
      </form>
    </dialog>
  </div>;
}
