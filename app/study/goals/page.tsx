import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { questionProgress } from '../../../lib/learning-progress';
import { revisionPlan } from '../../../lib/revision';
import { learnerEmail } from '../../../lib/study-learner';
import { goalPurposes, todayInKarachi } from '../../../lib/study-tools';
import { saveGoal } from './actions';

export default async function Goals({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const [aircraft, email, query] = await Promise.all([selectedAircraft(), learnerEmail(), searchParams]);
  const today = todayInKarachi();
  const db = database();
  const [[goal], [daily], questions] = await Promise.all([
    email ? db.$queryRaw<{ purpose: string; target_on: string; daily_target: number }[]>`
      SELECT purpose, target_on::text, daily_target FROM study_goals
      JOIN learners ON learners.id = study_goals.learner_id
      WHERE learners.email = ${email} AND aircraft_id = ${aircraft.id}
    ` : [],
    email ? db.$queryRaw<{ total: number }[]>`
      SELECT count(DISTINCT attempts.question_id)::int AS total FROM attempts
      JOIN study_sessions ON study_sessions.id = attempts.session_id
      JOIN learners ON learners.id = study_sessions.learner_id
      WHERE learners.email = ${email} AND study_sessions.aircraft_id = ${aircraft.id}
        AND attempts.answered_at >= (${today}::date::timestamp AT TIME ZONE 'Asia/Karachi')
    ` : [],
    questionProgress(email, aircraft.id),
  ]);
  const days = goal ? (Date.parse(goal.target_on) - Date.parse(today)) / 86400000 : 0;
  const plan = revisionPlan(questions);
  return (
    <main className="shell bank">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Study goals</h1>
      {goal && <section className="panel">
        <h2>{goal.purpose}</h2>
        <p>{days > 0 ? days + ' days remaining' : days === 0 ? 'Target date is today' : 'Target date has passed'}</p>
        <p>{daily?.total ?? 0} of {goal.daily_target} distinct questions answered today</p>
        <progress value={Math.min(daily?.total ?? 0, goal.daily_target)} max={goal.daily_target} aria-label="Daily study goal" />
      </section>}
      <form action={saveGoal} className="panel tools-form">
        <label>Goal<select name="purpose" defaultValue={goal?.purpose}>
          {goalPurposes.map((purpose) => <option key={purpose}>{purpose}</option>)}
        </select></label>
        <label>Target date<input type="date" name="date" required min={today} defaultValue={goal?.target_on} /></label>
        <label>Questions per day<input type="number" name="daily" min="1" max="100" defaultValue={goal?.daily_target ?? 15} required /></label>
        <button className="button">Save goal</button>
        {query.status === 'invalid' && <p role="alert">Choose a valid target date and 1–100 questions per day.</p>}
        {query.status === 'saved' && <p role="status">Goal saved.</p>}
      </form>
      <section className="panel">
        <h2>Today’s study plan</h2>
        {plan.due > 0 && <p><Link href="/study/revision">Start with {plan.due} due in Smart Revision</Link></p>}
        {questions.some((question) => question.recovery.unresolved) && <p><Link href="/study/mistakes">Review weaker concepts in Mistake Lab</Link></p>}
        <p><Link href="/study">Practice an aircraft system</Link> · <Link href="/study/progress">View study progress</Link></p>
      </section>
    </main>
  );
}
