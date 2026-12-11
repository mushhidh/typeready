'use client';

import { useActionState } from 'react';
import { manageUser } from './actions';

type Props = { id: string; email: string; admin: boolean; suspended: boolean };

export default function UserControls({ id, email, admin, suspended }: Props) {
  const [message, submit, pending] = useActionState(manageUser, '');
  return <form action={submit} onSubmit={event => {
    const button = (event.nativeEvent as SubmitEvent).submitter;
    if (!button || !window.confirm(button.textContent + ' for ' + email + '?')) event.preventDefault();
  }}>
    <input type="hidden" name="user" value={id} />
    <div className="user-controls">
      {!suspended && <>
        <button disabled={pending} name="action" value={admin ? 'demote' : 'promote'}>
          {admin ? 'Remove admin access' : 'Grant admin access'}
        </button>
        <button disabled={pending} name="action" value="logout">Sign out all sessions</button>
      </>}
      <button disabled={pending} name="action" value={suspended ? 'restore' : 'suspend'}>
        {suspended ? 'Restore access' : 'Suspend access'}
      </button>
    </div>
    <small role="status">{pending ? 'Updating…' : message}</small>
  </form>;
}
