'use client';

import { useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { deleteImportedQuestions } from './actions';

function ConfirmDelete() {
  const { pending } = useFormStatus();
  return <button className="button" type="submit" disabled={pending}>{pending ? 'Deleting…' : 'Delete all imported questions'}</button>;
}

export default function DeleteImports({ bank, count, fingerprint }: {
  bank: 'aircraft' | 'regulations'; count: number; fingerprint: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className="button secondary-button" onClick={() => dialog.current?.showModal()}>Delete imported questions</button>
    <dialog ref={dialog} className="panel delete-import-dialog" aria-labelledby="delete-import-title">
      <h2 id="delete-import-title">Delete {count} imported {count === 1 ? 'question' : 'questions'}?</h2>
      <p>This permanently deletes imported questions in {bank === 'regulations' ? 'the Rules & Regulations bank' : 'the Aircraft Systems bank'},
        along with their answers, review history and saved progress. Results for mixed exams will reflect the remaining questions.</p>
      <p>Manual questions, AI drafts and uploaded PDFs stay in TypeReady.</p>
      <div className="study-links">
        <button autoFocus type="button" className="button secondary-button" onClick={() => dialog.current?.close()}>Cancel</button>
        <form action={deleteImportedQuestions}>
          <input type="hidden" name="bank" value={bank} />
          <input type="hidden" name="fingerprint" value={fingerprint} />
          <ConfirmDelete />
        </form>
      </div>
    </dialog>
  </>;
}
