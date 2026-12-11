'use client';

import { useActionState } from 'react';
import { askTutor } from './actions';

export default function TutorForm({ source }: { source?: string }) {
  const [answer, action, pending] = useActionState(askTutor, '');
  return (
    <form action={action} className="panel tools-form">
      <input type="hidden" name="source" value={source ?? ''} />
      <label>Your question<textarea name="ask" required minLength={5} maxLength={500} rows={3}
        defaultValue={source ? 'Why is this answer correct?' : ''} /></label>
      <button className="button" disabled={pending}>{pending ? 'Looking up study material…' : 'Ask tutor'}</button>
      {answer && <p className="tutor-answer" role="status">{answer}</p>}
    </form>
  );
}
