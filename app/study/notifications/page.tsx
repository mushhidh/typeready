import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { questionProgress } from '../../../lib/learning-progress';
import { revisionPlan } from '../../../lib/revision';
import { learnerEmail } from '../../../lib/study-learner';
import { todayInKarachi } from '../../../lib/study-tools';

export default async function Notifications() {
  const [aircraft, email] = await Promise.all([selectedAircraft(), learnerEmail()]);
  const today = todayInKarachi();
  const db = database();
  const [questions, [cards], [goal]] = await Promise.all([
    questionProgress(email, aircraft.id),
    email ? db.$queryRaw<{ due: number }[]>`
      SELECT count(*)::int AS due
      FROM flashcard_reviews r
      JOIN learners l ON l.id = r.learner_id
      JOIN questions q ON q.id = r.question_id
      WHERE l.email = ${email} AND r.aircraft_id = ${aircraft.id}
        AND r.confidence IS NOT NULL AND r.due_at <= clock_timestamp()
        AND q.status = 'published'
        AND EXISTS (SELECT 1 FROM answer_options o WHERE o.question_id = q.id AND o.is_correct)
    ` : [],
    email ? db.$queryRaw<{ purpose: string; days: number }[]>`
      SELECT purpose, (target_on - ${today}::date)::int AS days
      FROM study_goals g JOIN learners l ON l.id = g.learner_id
      WHERE l.email = ${email} AND g.aircraft_id = ${aircraft.id}
        AND target_on BETWEEN ${today}::date AND ${today}::date + 7
    ` : [],
  ]);
  const revision = revisionPlan(questions);
  return (
    <main className="shell bank">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Study reminders</h1>
      {cards?.due || revision.due || goal ? (
        <ul className="question-list">
          {Boolean(cards?.due) && <li className="panel"><Link href="/study/flashcards">{cards.due} flashcard{cards.due === 1 ? '' : 's'} due</Link></li>}
          {revision.due > 0 && <li className="panel"><Link href="/study/revision">{revision.due} due in Smart Revision</Link></li>}
          {goal && <li className="panel"><Link href="/study/goals">
            {goal.purpose} target date {goal.days === 0 ? 'is today' : 'in ' + goal.days + (goal.days === 1 ? ' day' : ' days')}
          </Link></li>}
        </ul>
      ) : <p className="panel">You’re caught up. Due reviews and upcoming goal dates appear here.</p>}
      <nav className="study-links"><Link href="/study/goals">Study goals</Link><Link href="/study/readiness">Back to home</Link></nav>
    </main>
  );
}
