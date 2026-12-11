import Link from 'next/link';
import { RecoveryForm } from '../recovery-forms';

export default function RecoverAccount() {
  return (
    <main className="shell bank">
      <h1>Recover account</h1>
      <RecoveryForm />
      <p><Link href="/study/account">Back to sign in</Link></p>
    </main>
  );
}
