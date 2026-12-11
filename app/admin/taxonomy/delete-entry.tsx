'use client';

import { useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { deleteTaxonomy } from './actions';

function Confirm({ kind }: { kind: string }) {
  const { pending } = useFormStatus();
  return <button className="button" disabled={pending}>{pending ? 'Deleting…' : 'Confirm delete ' + kind}</button>;
}

export default function DeleteEntry({ kind, subject, entry, name }: {
  kind: 'subtopic' | 'concept'; subject: string; entry: string; name: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className="button secondary-button" onClick={() => dialog.current?.showModal()}>Delete {kind}</button>
    <dialog className="panel delete-import-dialog" ref={dialog} aria-label={'Delete ' + name}>
      <h2>Delete {name}?</h2>
      <p>{kind === 'subtopic'
        ? 'This also deletes its concepts. Assigned questions stay in the system without a subtopic.'
        : 'Assigned questions stay in their subtopic without a concept.'}</p>
      <div className="study-links">
        <button type="button" autoFocus className="button secondary-button" onClick={() => dialog.current?.close()}>Cancel</button>
        <form action={deleteTaxonomy}>
          <input type="hidden" name="kind" value={kind} />
          <input type="hidden" name="system" value={subject} />
          <input type="hidden" name="entry" value={entry} />
          <Confirm kind={kind} />
        </form>
      </div>
    </dialog>
  </>;
}
