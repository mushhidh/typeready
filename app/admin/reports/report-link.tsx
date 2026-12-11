import Link from 'next/link';
import { Flag } from 'lucide-react';
import { database } from '../../../lib/database';

export default async function ReportLink() {
  const [row] = await database().$queryRaw<{ count: number }[]>`
    SELECT count(DISTINCT question_id)::int AS count FROM question_reports WHERE resolved_at IS NULL
  `;
  return <Link className="report-link" href="/admin/reports">
    <Flag size={17} aria-hidden="true" /> Reported questions
    <strong>{row.count} open</strong>
  </Link>;
}
