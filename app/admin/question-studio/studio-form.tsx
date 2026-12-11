'use client';

import { useActionState } from 'react';
import { generateQuestion } from './actions';

type Choice = { id: string; name: string };

export default function StudioForm({ documents, systems }: { documents: Choice[]; systems: Choice[] }) {
  const [message, action, pending] = useActionState(generateQuestion, '');
  return (
    <form action={action} className="panel tools-form">
      <label>Document<select required name="document">{documents.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label>PDF page<input required name="page" type="number" min="1" /></label>
      <label>System<select required name="subject">{systems.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label>Difficulty<select name="difficulty"><option value="1">Introductory</option><option value="3">Intermediate</option><option value="4">Advanced</option></select></label>
      <label>Draft count<select name="count"><option>1</option><option>2</option><option>3</option></select></label>
      <label>Authorized excerpt<textarea name="excerpt" rows={6} minLength={60} maxLength={4000} required /></label>
      <label><input name="authorized" type="checkbox" value="yes" required /> I’m authorized to send this excerpt to the AI provider.</label>
      <button className="button" disabled={pending}>{pending ? 'Generating drafts…' : 'Generate drafts'}</button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
