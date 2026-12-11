'use client';

import { useActionState } from 'react';
import { generateRecoveryCode, resetPassword } from './recovery-actions';

export function RecoverySettings({ hasCode }: { hasCode: boolean }) {
  const [state, submit, pending] = useActionState(generateRecoveryCode, {});
  return (
    <form className="panel field-stack study-next" action={submit}>
      <h2>Account recovery</h2>
      <p>Keep a recovery code somewhere private. Each code can reset your password once. Generating a new code replaces the previous one.</p>
      <button className="button" disabled={pending}>{hasCode || state.code ? 'Replace recovery code' : 'Generate recovery code'}</button>
      {state.code && <p role="status"><code className="recovery-code">{state.code}</code></p>}
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}

export function RecoveryForm() {
  const [state, submit, pending] = useActionState(resetPassword, {});
  return (
    <form className="panel field-stack" action={submit}>
      {!state.success && (
        <>
          <label>Email<input type="email" name="email" maxLength={254} autoComplete="username" required /></label>
          <label>Recovery code<input name="code" autoComplete="off" spellCheck={false} required /></label>
          <label>New password<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={128} required /></label>
          <button className="button" disabled={pending}>Reset password</button>
        </>
      )}
      {state.message && <p role="status">{state.message}</p>}
    </form>
  );
}
