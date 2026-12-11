import Link from 'next/link';
import type { CSSProperties } from 'react';
import { CalendarDays } from 'lucide-react';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { bySubtopic, bySystem, questionProgress } from '../../../lib/learning-progress';
import { learnerEmail } from '../../../lib/study-learner';
import { masteryTone } from '../../../lib/study-experience';

const percent = (n: number, total: number) => total ? Math.round(n / total * 100) : 0;
const dateLabel = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' });
type Activity = { day: string; correct: number; total: number };

export default async function Progress({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const [email, aircraft, query] = await Promise.all([learnerEmail(), selectedAircraft(), searchParams]);
  const days = query.days === '30' ? 30 : query.days === '14' ? 14 : 7;
  const questions = await questionProgress(email, aircraft.id);
  const [activity, [totals]] = email ? await Promise.all([
    database().$queryRaw<Activity[]>`
      WITH dates AS (
        SELECT ((now() AT TIME ZONE 'Asia/Karachi')::date - series.days)::date AS day
        FROM generate_series(0, ${days - 1}::int) AS series(days)
      ), attempts_by_day AS (
        SELECT (a.answered_at AT TIME ZONE 'Asia/Karachi')::date AS day,
          count(*) FILTER (WHERE a.is_correct)::int AS correct,
          count(*)::int AS total
        FROM attempts a JOIN study_sessions s ON s.id = a.session_id JOIN learners l ON l.id = s.learner_id
        WHERE l.email = ${email} AND s.aircraft_id = ${aircraft.id}
          AND a.answered_at >= ((now() AT TIME ZONE 'Asia/Karachi')::date - ${days - 1}::int)::timestamp AT TIME ZONE 'Asia/Karachi'
        GROUP BY 1
      )
      SELECT dates.day::text, coalesce(a.correct, 0) AS correct, coalesce(a.total, 0) AS total
      FROM dates LEFT JOIN attempts_by_day a USING (day) ORDER BY dates.day
    `,
    database().$queryRaw<{ measured: number; sessions: number }[]>`
      SELECT coalesce(sum(a.response_ms), 0)::float8 AS measured, count(DISTINCT a.session_id)::int AS sessions
      FROM attempts a JOIN study_sessions s ON s.id = a.session_id JOIN learners l ON l.id = s.learner_id
      WHERE l.email = ${email} AND s.aircraft_id = ${aircraft.id}
        AND a.answered_at >= ((now() AT TIME ZONE 'Asia/Karachi')::date - ${days - 1}::int)::timestamp AT TIME ZONE 'Asia/Karachi'
    `,
  ]) : [[], []];
  const systems = bySystem(questions).sort((a, b) => b.mastery / b.total - a.mastery / a.total || a.name.localeCompare(b.name));
  const topics = bySubtopic(questions);
  const total = questions.length;
  const attempted = questions.filter((question) => question.attempts > 0).length;
  const needsAttention = questions.filter((question) => question.recovery.unresolved).length;
  const mastered = questions.filter((question) => question.mastery >= .8 && !question.recovery.unresolved).length;
  const learning = Math.max(0, attempted - mastered - needsAttention);
  const coverage = [
    { label: 'Mastered', count: mastered, color: 'var(--theme-good)' },
    { label: 'Learning', count: learning, color: 'var(--theme-orange)' },
    { label: 'Needs attention', count: needsAttention, color: 'var(--theme-red)' },
    { label: 'Not attempted', count: total - attempted, color: 'var(--theme-line)' },
  ];
  let stop = 0;
  const segments = coverage.map(({ count, color }) => {
    const start = stop;
    stop += total ? count / total * 100 : 0;
    return color + ' ' + start + '% ' + stop + '%';
  });
  const mastery = percent(questions.reduce((sum, question) => sum + question.mastery, 0), total);
  const minutes = Math.floor((totals?.measured ?? 0) / 60000);
  const points = activity.flatMap((day, index) => day.total ? [{
    x: 34 + index / (days - 1) * 322, y: 182 - percent(day.correct, day.total) * 1.6, day,
  }] : []);

  return (
    <main className="shell bank experience-screen">
      <p className="eyebrow">{aircraft.name}</p>
      <h1 className="heading-with-icon"><CalendarDays aria-hidden="true" /> Performance overview</h1>
      <nav className="study-links" aria-label="Date range">
        {[7, 14, 30].map((range) => <Link key={range} href={'/study/progress?days=' + range} aria-current={range === days ? 'page' : undefined}>Last {range} days</Link>)}
      </nav>
      <div className="performance-stats">
        <section className="experience-card"><span>Overall mastery</span><strong className="feedback-good">{mastery}%</strong><small>Current question bank</small></section>
        <section className="experience-card"><span>Study time</span><strong>{totals?.measured && !minutes ? '<1 min' : Math.floor(minutes / 60) + 'h ' + minutes % 60 + 'm'}</strong><small title="Sum of recorded question response times">{totals?.sessions ?? 0} active {totals?.sessions === 1 ? 'session' : 'sessions'} · measured answer time</small></section>
      </div>
      <section className="experience-section">
        <h2>Knowledge improvement</h2>
        {points.length ? <>
          <svg role="img" className="accuracy-chart" viewBox="0 0 370 211" aria-label="Daily answer accuracy">
            {[0, 25, 50, 75, 100].map((mark) => <g key={mark}>
              <line x1="34" y1={182 - mark * 1.6} x2="356" y2={182 - mark * 1.6} />
              <text x="28" y={186 - mark * 1.6} textAnchor="end">{mark + '%'}</text>
            </g>)}
            <polyline points={points.map(({ x, y }) => x + ',' + y).join(' ')} />
            {points.map(({ x, y, day }) => <circle key={day.day} cx={x} cy={y} r="4">
              <title>{dateLabel.format(new Date(day.day)) + ' · ' + percent(day.correct, day.total) + '% accuracy'}</title>
            </circle>)}
            <text x="34" y="204">{dateLabel.format(new Date(activity[0].day))}</text>
            <text x="356" y="204" textAnchor="end">{dateLabel.format(new Date(activity.at(-1)!.day))}</text>
          </svg>
          <details><summary>Daily accuracy values</summary>
            <ul>{points.map(({ day }) => <li key={day.day}>{dateLabel.format(new Date(day.day))} · {day.correct}/{day.total} correct · {percent(day.correct, day.total)}%</li>)}</ul>
          </details>
        </> : <p className="muted">Answer questions to see your accuracy over time.</p>}
      </section>
      <section className="experience-section">
        <h2>Question bank coverage</h2>
        <div className="coverage-layout">
          <div className="coverage-ring" style={{ '--segments': total ? segments.join(', ') : 'var(--theme-line) 0% 100%' } as CSSProperties}>
            <span><strong>{percent(attempted, total)}%</strong><small>Attempted</small></span>
          </div>
          <ul className="coverage-legend">{coverage.map(({ label, color, count }) => <li key={label}>
            <span style={{ background: color }} aria-hidden="true" /><span>{label}</span><strong>{percent(count, total)}%</strong>
          </li>)}</ul>
        </div>
      </section>
      <section className="experience-section">
        <h2>System mastery</h2>
        <ul className="mastery-list">{systems.map((system) => {
          const score = percent(system.mastery, system.total);
          return <li key={String(system.id)} data-tone={system.attempted ? masteryTone(score) : 'neutral'}>
            <Link href={'/study/systems?system=' + system.id}>{system.name}</Link><strong>{score}%</strong>
            <span className="mastery-track" aria-hidden="true"><i style={{ width: score + '%' }} /></span>
          </li>;
        })}</ul>
      </section>
      {topics.length > 0 && <details className="experience-section">
        <summary>Progress by subtopic and concept</summary>
        <ul className="question-list">{topics.map((topic) => <li className="panel" key={String(topic.id)}>
          <p className="eyebrow">{topic.system}</p>
          <h3><Link href={'/study?focus=subtopic:' + topic.id}>{topic.name}</Link></h3>
          <p>{topic.attempted} of {topic.total} attempted · {topic.firstCorrect} correct on the first try</p>
          <ul className="missed-list">{[...topic.concepts.values()].map((concept) => <li key={String(concept.id)}>
            <Link href={'/study?focus=concept:' + concept.id}>{concept.name}</Link> · {concept.attempted}/{concept.total} attempted
          </li>)}</ul>
        </li>)}</ul>
      </details>}
      <nav className="study-links"><Link href="/study/revision">Smart recommendations</Link><Link href="/study/mistakes">Mistake library</Link></nav>
    </main>
  );
}
