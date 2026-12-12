import Link from 'next/link';
import { notFound } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { questionNumber } from '../../../lib/question-bank';
import { signedInLearner } from '../../../lib/study-learner';

async function resolveReports(data: FormData) {
  'use server';
  const admin = await signedInLearner();
  const question = parseId(data.get('question'));
  const through = parseId(data.get('through'));
  if (!admin?.is_admin || !question || !through) notFound();
  await database().$executeRaw`
    UPDATE question_reports SET resolved_at = now(), resolved_by = ${admin.id}
    WHERE question_id = ${question} AND id <= ${through} AND resolved_at IS NULL
  `;
  revalidatePath('/admin/reports');
  revalidatePath('/questions');
  revalidatePath('/questions/regulations');
  revalidatePath('/study/account');
}

export default async function Reports({ searchParams }: { searchParams: Promise<{ bank?: string }> }) {
  if (!(await signedInLearner())?.is_admin) notFound();
  const { bank } = await searchParams;
  const regulations = bank === 'regulations' ? true : bank === 'aircraft' ? false : null;
  const reports = await database().$queryRaw<{
    id: bigint; source_qid: string | null; prompt: string; latest: Date; through: bigint; count: number;
    notes: string[];
  }[]>`
    SELECT q.id, q.source_qid, q.prompt, max(r.reported_at) AS latest,
           max(r.id) AS through, count(*)::int AS count,
           coalesce(array_agg(r.note ORDER BY r.reported_at DESC, r.id DESC)
             FILTER (WHERE r.note <> ''), ARRAY[]::text[]) AS notes
    FROM question_reports r JOIN questions q ON q.id = r.question_id
    WHERE r.resolved_at IS NULL AND (${regulations}::boolean IS NULL OR q.regulations = ${regulations}::boolean)
    GROUP BY q.id ORDER BY latest DESC, q.id
  `;
  return <main className="shell bank">
    <Link href={regulations ? '/questions/regulations' : '/questions'}>← Question Bank</Link>
    <h1>Reported questions</h1>
    {!reports.length && <p>No open reports.</p>}
    {reports.map(row => <article key={String(row.id)} className="panel study-history">
      <p className="eyebrow">{questionNumber(row.id, row.source_qid)} · {row.count} {row.count === 1 ? 'report' : 'reports'}</p>
      <h2>{row.prompt}</h2>
      <p>Last reported {row.latest.toUTCString()}</p>
      {row.notes.length > 0 && <section>
        <h3>Report notes</h3>
        <ul className="report-notes">{row.notes.map((note, index) => <li key={index}>{note}</li>)}</ul>
      </section>}
      <form action={resolveReports} className="study-links">
        <input type="hidden" name="question" value={String(row.id)} />
        <input type="hidden" name="through" value={String(row.through)} />
        <Link href={'/questions/edit/' + row.id}>Review and edit</Link>
        <button className="button">Mark resolved</button>
      </form>
    </article>)}
  </main>;
}
