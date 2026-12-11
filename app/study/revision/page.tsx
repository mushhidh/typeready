import Link from 'next/link';
import type { CSSProperties } from 'react';
import { BookOpen, Brain, CalendarClock, Compass, SlidersHorizontal, Sparkles, Target } from 'lucide-react';
import { selectedAircraft } from '../../../lib/aircraft';
import { questionProgress, recentExamScores } from '../../../lib/learning-progress';
import { learnerEmail } from '../../../lib/study-learner';
import { knowledgeStatus, reviewPlan, revisionLimits, studyReadiness } from '../../../lib/adaptive-learning';
import { database } from '../../../lib/database';
import { revisionPreferences } from '../../../lib/revision-preferences';
import { reviewIntervals, studyRecommendations } from '../../../lib/study-priority';
import { saveRevisionPreferences, startSmartRevision } from '../actions';

export default async function Revision() {
  const [email, aircraft] = await Promise.all([learnerEmail(), selectedAircraft()]);
  const [questions, settings, active] = await Promise.all([
    questionProgress(email, aircraft.id), revisionPreferences(email, aircraft.id),
    email ? database().study_sessions.findFirst({
      where: { learners: { email }, aircraft_id: aircraft.id, subject_id: null, mode: 'revision', revision_kind: 'smart', finished_at: null },
      select: { id: true }, orderBy: { id: 'desc' },
    }) : null,
  ]);
  const plan = reviewPlan(questions, settings.question_limit, settings.include_new);
  const { score: readiness, attempted, minimum } = studyReadiness(questions, await recentExamScores(email, aircraft.id));
  const [week] = email ? await database().$queryRaw<{ current: number | null; previous: number | null }[]>`
    SELECT avg(a.is_correct::int) FILTER (WHERE a.answered_at >= now() - interval '7 days')::float8 AS current,
      avg(a.is_correct::int) FILTER (WHERE a.answered_at < now() - interval '7 days')::float8 AS previous
    FROM attempts a JOIN study_sessions s ON s.id = a.session_id JOIN learners l ON l.id = s.learner_id
    WHERE l.email = ${email} AND s.aircraft_id = ${aircraft.id} AND NOT a.is_retry AND a.answered_at >= now()-interval '14 days'
  ` : [];
  const change = week && week.current !== null && week.previous !== null ? Math.round((week.current - week.previous) * 100) : null;
  const recommendations = studyRecommendations(questions);
  const groups = recommendations.flatMap((group) => {
    const entries = plan.reviews.filter((question) => question.subjectId === group.subject);
    return entries.length ? [{ ...group, entries }] : [];
  });
  const known = questions.filter((question) => knowledgeStatus(question) === 'Mastered').length;
  const stats = [
    { label: 'Due now', value: plan.due, Icon: CalendarClock, tone: 'due' },
    { label: 'Weak questions', value: plan.weak, Icon: Target, tone: 'weak' },
    { label: 'New in this plan', value: plan.newQuestions.length, Icon: Sparkles, tone: 'new' },
  ];

  return (
    <main className="shell bank experience-screen revision-dashboard">
      <header className="revision-heading">
        <span><Brain aria-hidden="true" /></span>
        <div><p className="eyebrow">{aircraft.name}</p><h1>Smart Revision</h1></div>
      </header>
      <section className="revision-readiness" aria-label="Knowledge readiness">
        <div>
          <p className="eyebrow">Your knowledge readiness</p>
          <h2>{readiness === null ? 'Building baseline' : change !== null && change > 0 ? 'Improving steadily' : 'Your study readiness'}</h2>
          <p>{!minimum ? 'No published questions.' : readiness === null ? `Answer ${minimum - attempted} more distinct questions to see your readiness score.` : groups.length ? 'Focus on ' + groups.slice(0, 2).map((group) => group.system).join(' and ') + '.' : 'Your plan adapts as you answer more questions.'}</p>
          {change !== null && <p className="revision-trend">{change > 0 ? '+' : ''}{change} points in answer accuracy vs. last week</p>}
        </div>
        <div className="revision-ring" style={{ '--percent': (readiness ?? 0) + '%' } as CSSProperties}>
          <div><strong>{!minimum ? '—' : readiness === null ? `${attempted}/${minimum}` : readiness + '%'}</strong><small>{minimum && readiness === null ? 'Baseline' : 'Readiness'}</small></div>
        </div>
      </section>
      <div className="revision-stats">{stats.map(({ label, value, Icon, tone }) => <div key={label} data-revision-tone={tone}>
        <Icon size={20} aria-hidden="true" /><strong>{value}</strong><small>{label}</small>
      </div>)}</div>
      <section className="revision-plan">
        <h2>Today’s personalized plan</h2>
        <ul className="system-rows">
          {groups.map((group) => <li key={String(group.subject)} className="revision-plan-row">
            <BookOpen aria-hidden="true" />
            <Link href={'/study/systems?system=' + group.subject}>
              <strong>{group.system}</strong><small>{group.reason}{group.entries[0].subtopic && ' · ' + group.entries[0].subtopic}</small>
            </Link>
            <span><strong>{group.entries.length}</strong><small>Questions</small></span>
          </li>)}
          {plan.newQuestions.length > 0 && <li className="revision-plan-row">
            <Compass aria-hidden="true" /><span><strong>Explore new topics</strong><small>Expand your question coverage</small></span>
            <span><strong>{plan.newQuestions.length}</strong><small>Questions</small></span>
          </li>}
        </ul>
        {active ? <div className="revision-start"><Link className="button" href={'/study/' + active.id}>
          <strong>Resume Smart Revision</strong></Link></div> : plan.entries.length ? <form action={startSmartRevision} className="revision-start">
          <input type="hidden" name="plan" value="daily" />
          <button className="button"><strong>Start Smart Revision</strong><small>{plan.entries.length} questions · About {plan.minutes} min</small></button>
        </form> : <p>You’re caught up. Enable new questions in Plan settings to keep studying.</p>}
      </section>
      <nav className="study-links"><Link href="/study/revision/profile">Knowledge profile · {known} mastered</Link><Link href="/study/mistakes">Mistake library</Link></nav>
      <details className="experience-card revision-settings">
        <summary className="heading-with-icon"><SlidersHorizontal size={18} aria-hidden="true" />Plan settings</summary>
        <form action={saveRevisionPreferences} className="tools-form">
          <label>Questions per session<select name="limit" defaultValue={settings.question_limit}>{revisionLimits.map((limit) => <option key={limit}>{limit}</option>)}</select></label>
          <label><input type="checkbox" name="includeNew" value="yes" defaultChecked={settings.include_new} />Include new questions</label>
          <button className="button secondary-button">Save plan settings</button>
        </form>
      </details>
      <details className="experience-card revision-settings">
        <summary>How retention and readiness are estimated</summary>
        <h3>Knowledge retention</h3>
        <svg viewBox="0 0 390 190" className="retention-chart" role="img" aria-label="Illustration showing retention decreasing over time and increasing after spaced reviews">
          {[24, 58, 92, 126, 160].map((y) => <line key={y} x1="30" y1={y} x2="380" y2={y} stroke="var(--theme-line)" />)}
          <path d="M30 24 C70 105 170 151 380 157" stroke="var(--theme-red)" strokeWidth="3" strokeDasharray="6 4" fill="none" />
          <path d="M30 24 L82 94 V24 L154 70 V24 L245 54 V24 L380 46" stroke="var(--theme-good)" strokeWidth="3" fill="none" />
          {[82, 154, 245].map((x) => <circle key={x} cx={x} cy="24" r="4" fill="var(--theme-teal)" />)}
          <text x="30" y="180">Start</text><text x="345" y="180">Time</text>
        </svg>
        <p>Illustration only. Your question profile estimates retention from mastery and time since review.</p>
        <p>Successful spaced reviews use {reviewIntervals.join(', ')} day intervals. Guesses and unsure answers return the next day. Incorrect answers return later in a study session and are scheduled again soon.</p>
        <p>Readiness starts after 20 distinct questions, or the whole bank if smaller. Coverage contributes 30%, mastery 25%, accuracy 15%, estimated retention 15% and confident correct answers 5%. Unanswered questions earn no points.</p>
        <p>The remaining 10% comes from correct answers across your last five completed exams. Until you complete an exam, this part earns zero points.</p>
      </details>
    </main>
  );
}
