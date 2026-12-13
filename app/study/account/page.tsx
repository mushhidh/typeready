import { signedInLearner } from '../../../lib/study-learner';
import Link from 'next/link';
import { register, signIn, signOut } from './actions';
import { RecoverySettings } from './recovery-forms';
import ReportLink from '../../admin/reports/report-link';
import AircraftPicker from '../aircraft/aircraft-picker';

const adminLinks = [
  ['Registered Users', '/admin/users'],
  ['Aircraft Systems Question Bank', '/questions'],
  ['Rules & Regulations Question Bank', '/questions/regulations'],
  ['Add question', '/questions/new'],
  ['Technical review queue', '/questions?status=in_review'],
  ['AI Question Studio', '/admin/question-studio'],
  ['Document Library', '/admin/documents'],
  ['Aircraft management', '/admin/aircraft'],
  ['Subtopics and concepts', '/admin/taxonomy'],
] as const;

const messages: Record<string, string> = {
  'sign-in-required': 'Sign in or create an account to study and take exams.',
  invalid: 'Enter a name, a valid email address, and a password between 12 and 128 characters.',
  existing: 'An account already uses that email. Sign in below.',
  failed: 'The email or password was incorrect.',
  invite: 'Enter the private beta invitation code.',
};

export default async function Account({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const learner = await signedInLearner();
  const { message } = await searchParams;
  return (
    <main className="shell bank">
      <h1>Learner account</h1>
      {(message === 'aircraft-saved' || message === 'aircraft-invalid') &&
        <p role="status">{message === 'aircraft-saved' ? 'Aircraft saved.' : 'Choose an available aircraft.'}</p>}
      <AircraftPicker profile />
      {learner ? (
        <>
          <form className="panel" action={signOut}>
            <p>Signed in as <strong>{learner.display_name}</strong> ({learner.email}).{learner.is_admin && ' Administrator account.'}</p>
            <button className="button">Sign out</button>
          </form>
          {learner.is_admin && (
            <section className="panel study-history" aria-labelledby="administration-heading">
              <h2 id="administration-heading">Administration</h2>
              <nav className="study-links" aria-label="Admin tools">
                <ReportLink />
                {adminLinks.map(([label, href]) => <Link key={href} href={href}>{label}</Link>)}
              </nav>
            </section>
          )}
          <RecoverySettings hasCode={Boolean(learner.recovery_hash)} />
        </>
      ) : (
        <>
          {message && Object.hasOwn(messages, message) && <p className="panel" role="alert">{messages[message]}</p>}
          <div className="progress-grid">
            <form className="panel field-stack" action={register}>
              <h2>Create an account</h2>
              <p>Creating an account here keeps the guest progress from this browser.</p>
              <label>Name<input name="name" autoComplete="name" required maxLength={80} /></label>
              <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
              <label>Password<input name="password" type="password" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
              {process.env.TYPEREADY_BETA_INVITE && <label>Invitation code<input name="invite" type="password" required /></label>}
              <button className="button">Create account</button>
            </form>
            <form className="panel field-stack" action={signIn}>
              <h2>Sign in</h2>
              <label>Email<input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
              <label>Password<input name="password" type="password" autoComplete="current-password" required maxLength={128} /></label>
              <button className="button">Sign in</button>
              <Link href="/study/account/recover">Use a recovery code</Link>
            </form>
          </div>
        </>
      )}
    </main>
  );
}
