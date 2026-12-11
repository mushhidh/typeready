'use client';

import { useRef } from 'react';
import { useFormStatus } from 'react-dom';
import { bulkPublishDrafts } from './actions';

function PublishButton() {
  const { pending } = useFormStatus();
  return <button className="button" disabled={pending}>{pending ? 'Publishing…' : 'Approve and publish drafts'}</button>;
}

export default function BulkPublish({ aircraft, name, count }: { aircraft: string; name: string; count: number }) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button type="button" className="button" onClick={() => dialog.current?.showModal()}>Bulk publish</button>
    <dialog ref={dialog} className="panel delete-import-dialog" aria-labelledby="bulk-publish-title">
      <h2 id="bulk-publish-title">Publish {count} {count === 1 ? 'draft' : 'drafts'}?</h2>
      <p>Publishes eligible drafts for {name} across all systems. Questions with saved revisions use their individual review workflow.</p>
      <form action={bulkPublishDrafts} className="field-stack">
        <input type="hidden" name="aircraft" value={aircraft} />
        <input type="hidden" name="count" value={count} />
        <label className="inline-choice"><input type="checkbox" name="verified" value="yes" required />
          I verified the answers and applicable sources for these drafts.
        </label>
        <div className="study-links">
          <button autoFocus type="button" className="button secondary-button" onClick={() => dialog.current?.close()}>Cancel</button>
          <PublishButton />
        </div>
      </form>
    </dialog>
  </>;
}
