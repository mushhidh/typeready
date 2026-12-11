import Link from 'next/link';
import { notFound } from 'next/navigation';
import { parseId } from '../../../../lib/atr';
import { database } from '../../../../lib/database';
import { isLocalEditor } from '../../../../lib/local-access';
import { questionNumber } from '../../../../lib/question-bank';

export default async function Analytics({ params }: { params: Promise<{ id: string }> }) {
  const id = parseId((await params).id);
  if (!id || !await isLocalEditor()) notFound();
  const db = database();
  const question = await db.questions.findUnique({
    where: { id }, select: { prompt: true, source_qid: true, knowledge_version: true, content_version: true, question_type: true,
      subjects: { select: { name: true } }, answer_options: { orderBy: { id: 'asc' } } },
  });
  if (!question) notFound();
  const [summary, distribution] = await Promise.all([
    db.$queryRaw<{ attempts: number; correct: number; seconds: number | null }[]>`
      SELECT count(*)::int AS attempts, count(*) FILTER (WHERE is_correct)::int AS correct, avg(response_ms / 1000.0)::float8 AS seconds
      FROM attempts WHERE question_id = ${id} AND knowledge_version = ${question.knowledge_version} AND NOT is_retry
    `,
    db.$queryRaw<{ option: bigint; choices: number }[]>`
      SELECT option, count(*)::int AS choices
      FROM attempts CROSS JOIN LATERAL unnest(CASE WHEN cardinality(selected_options) > 0 THEN selected_options ELSE ARRAY[option_id] END) AS picked(option)
      WHERE question_id = ${id} AND knowledge_version = ${question.knowledge_version} AND NOT is_retry GROUP BY option
    `,
  ]);
  const { attempts, correct, seconds } = summary[0];
  const byOption = new Map(distribution.map((row) => [row.option, row.choices]));
  const percent = (value: number) => attempts ? Math.round(value * 100 / attempts) : 0;
  const concern = question.answer_options.find((option) => !option.is_correct && percent(byOption.get(option.id) ?? 0) >= 40);
  return <main className="shell bank experience-screen">
    <Link href={'/questions/edit/' + id}>Back to question editor</Link>
    <p className="eyebrow">{questionNumber(id, question.source_qid)} · {question.subjects.name}</p>
    <h1>Question analytics</h1><p>{question.prompt}</p>
    <div className="bank-stats">
      <div><strong>{attempts}</strong><span>Attempts</span></div>
      <div><strong>{attempts ? percent(correct) + '%' : '—'}</strong><span>Correct</span></div>
      <div><strong>{seconds === null ? '—' : Math.round(seconds) + 's'}</strong><span>Average time</span></div>
    </div>
    <section className="experience-section"><h2>Answer distribution</h2>
      <ul className="mastery-list">{question.answer_options.map((option, index) => {
        const share = percent(byOption.get(option.id) ?? 0);
        return <li key={String(option.id)} data-tone={option.is_correct ? 'good' : 'weak'}>
          <span>{String.fromCharCode(65 + index)} · {option.answer_text}</span><strong>{share}%</strong>
          <span className="mastery-track" aria-hidden="true"><i style={{ width: share + '%' }} /></span>
        </li>;
      })}</ul>
      {question.question_type === 'multiple' && <p className="muted">Each percentage is the share of attempts that selected that option.</p>}
      {!attempts && <p>Answer statistics will appear after learners attempt this question.</p>}
      {concern && attempts >= 5 && <aside className="experience-card"><h3>Technical review suggested</h3>
        <p>{percent(byOption.get(concern.id) ?? 0)}% selected “{concern.answer_text}”, an incorrect answer. Check the wording, explanation, and source.</p></aside>}
    </section>
  </main>;
}
