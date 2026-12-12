import Link from 'next/link';
import { Flag } from 'lucide-react';
import { database } from '../../../lib/database';

export default async function ReportLink({ bank }: { bank?: 'aircraft' | 'regulations' }) {
  const regulations = bank ? bank === 'regulations' : null;
  const [row] = await database().$queryRaw<{ count: number }[]>`
    SELECT count(DISTINCT r.question_id)::int AS count FROM question_reports r JOIN questions q ON q.id = r.question_id
    WHERE r.resolved_at IS NULL AND (${regulations}::boolean IS NULL OR q.regulations = ${regulations}::boolean)
  `;
  return <Link className="report-link" href={bank ? '/admin/reports?bank=' + bank : '/admin/reports'}>
    <Flag size={17} aria-hidden="true" /> Reported questions
    <strong>{row.count} open</strong>
  </Link>;
}
