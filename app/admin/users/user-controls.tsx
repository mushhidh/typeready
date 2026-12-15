'use client';

import { useActionState } from 'react';
import { CirclePause, KeyRound, LogOut, Shield, ShieldOff } from 'lucide-react';
import { manageUser } from './actions';

type Props = { id: string; email: string; admin: boolean; suspended: boolean };

export function UserSort({ sort }: { sort: 'asc' | 'desc' }) {
  return <select aria-label="Sort users" form="users-filter" name="sort" defaultValue={sort}
    onChange={event => event.currentTarget.form?.requestSubmit()}>
    <option value="asc">Name (A–Z)</option>
    <option value="desc">Name (Z–A)</option>
  </select>;
}

export default function UserControls({ id, email, admin, suspended }: Props) {
  const [state, submit, pending] = useActionState(manageUser, {});
  return <form action={submit} onSubmit={event => {
    const button = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const warning = button?.value === 'reset-code' ? ' This replaces any existing recovery code.' : '';
    if (!button || !window.confirm(button.textContent + ' for ' + email + '?' + warning)) event.preventDefault();
  }}>
    <input type="hidden" name="user" value={id} />
    <div className="user-controls">
      {!suspended && <>
        <button disabled={pending} name="action" value={admin ? 'demote' : 'promote'}>
          {admin ? <ShieldOff size={18} aria-hidden /> : <Shield size={18} aria-hidden />}
          {admin ? 'Remove admin access' : 'Grant admin access'}
        </button>
        <button disabled={pending} name="action" value="logout"><LogOut size={18} aria-hidden />Sign out all sessions</button>
      </>}
      <button disabled={pending} name="action" value={suspended ? 'restore' : 'suspend'}>
        <CirclePause size={18} aria-hidden />
        {suspended ? 'Restore access' : 'Suspend access'}
      </button>
      {!suspended && <button disabled={pending} name="action" value="reset-code">
        <KeyRound size={18} aria-hidden />Generate password reset code
      </button>}
    </div>
    <div role="status">
      {pending ? 'Updating…' : state.message}
      {!pending && state.code && !suspended && <div className="user-reset-code">
        <strong>One-time password reset code</strong>
        <code className="recovery-code">{state.code}</code>
        <small>Share privately with {email} for the account recovery page.</small>
      </div>}
    </div>
  </form>;
}
