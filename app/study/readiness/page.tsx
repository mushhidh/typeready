import { ArrowRight, Bell, BookOpen, ChevronRight, CircleX, ClipboardCheck, Flame, Layers, Target, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import SystemIllustration from './system-illustration';
import { database } from '../../../lib/database';
import { questionProgress } from '../../../lib/learning-progress';
import { studyRecommendations } from '../../../lib/study-priority';
import { guestEmail, signedInLearner } from '../../../lib/study-learner';

const studyTimeZone = 'Asia/Karachi';
const dayMs = 24 * 60 * 60 * 1000;
const countFormatter = new Intl.NumberFormat('en');

function studyStreak(days: string[], today: string) {
  const answeredDays = new Set(days);
  let day = Date.parse(`${today}T00:00:00Z`);
  if (!answeredDays.has(today)) day -= dayMs;
  let streak = 0;
  while (answeredDays.has(new Date(day).toISOString().slice(0, 10))) {
    streak++;
    day -= dayMs;
  }
  return streak;
}

export default async function Readiness() {
  const [learner, aircraft] = await Promise.all([signedInLearner(), selectedAircraft()]);
  const email = learner?.email ?? await guestEmail();
  const questions = await questionProgress(email, aircraft.id);
  const db = database();
  const [latest, recent, activities] = await Promise.all([
    email ? db.study_sessions.findFirst({
      where: { learners: { email }, aircraft_id: aircraft.id, question_ids: { isEmpty: false } },
      select: {
        id: true, mode: true, finished_at: true, subjects: { select: { name: true } }, question_ids: true,
        _count: { select: { attempts: { where: { is_retry: false } } } },
        exam_papers: { select: { _count: { select: { exam_items: { where: { option_id: { not: null } } } } } } },
      },
      orderBy: { id: 'desc' },
    }) : null,
    email ? db.study_sessions.findMany({
      where: { learners: { email }, aircraft_id: aircraft.id, mode: 'exam', finished_at: { not: null }, exam_papers: { isNot: null } },
      select: { id: true, question_ids: true, _count: { select: { attempts: { where: { is_correct: true } } } } },
      orderBy: { finished_at: 'desc' }, take: 5,
    }) : [],
    email ? db.$queryRaw<{ answered: number; days: string[]; today: string }[]>`
      SELECT count(*)::integer AS answered,
             coalesce(array_agg(DISTINCT to_char(a.answered_at AT TIME ZONE ${studyTimeZone}, 'YYYY-MM-DD')), ARRAY[]::text[]) AS days,
             to_char(now() AT TIME ZONE ${studyTimeZone}, 'YYYY-MM-DD') AS today
      FROM attempts a
      JOIN study_sessions s ON s.id = a.session_id
      JOIN learners l ON l.id = s.learner_id
      WHERE s.aircraft_id = ${aircraft.id} AND l.email = ${email}
    ` : [],
  ]);
  const activity = activities[0];
  const streak = activity ? studyStreak(activity.days, activity.today) : 0;
  const attempted = questions.filter(({ firstCorrect }) => firstCorrect !== null).length;
  const missed = questions.filter(({ recovery }) => recovery.unresolved).length;
  const [weak] = studyRecommendations(questions);
  const scores = recent.filter((exam) => exam.question_ids.length > 0).map((exam) => ({
    id: exam.id, correct: exam._count.attempts, total: exam.question_ids.length,
    percent: Math.round(exam._count.attempts / exam.question_ids.length * 100),
  }));
  const latestSystems = scores.length ? await db.$queryRaw<{ name: string; total: number; correct: number }[]>`
    SELECT i.system_name AS name, count(*)::integer AS total,
           (count(*) FILTER (WHERE a.is_correct))::integer AS correct
    FROM exam_items i
    LEFT JOIN attempts a ON a.session_id = i.session_id AND a.question_id = i.question_id
    WHERE i.session_id = ${scores[0].id}
    GROUP BY i.system_name ORDER BY i.system_name
  ` : [];
  const firstPass = attempted ? Math.round(questions.filter(({ firstCorrect }) => firstCorrect).length / attempted * 100) : null;
  const readiness = scores[0]?.percent ?? firstPass;
  const readinessBasis = scores[0] ? `Latest exam · ${scores[0].correct} of ${scores[0].total} correct` :
    firstPass === null ? 'Answer questions to see a readiness estimate' : `First-pass accuracy · ${attempted} questions attempted`;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hourCycle: 'h23', timeZone: studyTimeZone }).format());
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  const ongoing = latest && !latest.finished_at;
  const isExam = latest?.mode === 'exam';
  const sessionUrl = latest ? (isExam ? '/study/exam/' : '/study/') + latest.id : '/study';
  const answered = latest?.exam_papers?._count.exam_items ?? latest?._count.attempts ?? 0;
  const total = latest?.question_ids.length ?? questions.length;
  const completed = Math.min(total, latest ? answered : attempted);
  const remaining = total - completed;
  const percent = total ? Math.round(completed / total * 100) : 0;
  const nextQuestion = latest && !isExam
    ? questions.find(({ questionId }) => questionId === latest.question_ids[completed]) : undefined;
  const module = isExam ? 'Exam' : latest?.subjects?.name ?? nextQuestion?.system ?? (latest ? 'Smart Revision' : 'Aircraft systems');
  const quickLinks = [
    { title: 'Study mode', detail: 'Learn at your pace', href: '/study', icon: BookOpen, color: 'purple' },
    { title: 'Exam mode', detail: 'Test your knowledge', href: '/study/exam', icon: ClipboardCheck, color: 'blue' },
    { title: 'Wrong answers', detail: `${missed} to review`, href: '/study/mistakes', icon: CircleX, color: 'red' },
    { title: 'Flashcards', detail: 'Recall and review', href: '/study/flashcards', icon: Layers, color: 'green' },
  ];

  return (
    <main className="shell readiness dashboard" aria-label="Readiness Dashboard">
      <header className="dashboard-greeting">
        <div>
          <p>{greeting}, Captain</p>
          <h1>{learner?.display_name ?? 'TypeReady'}</h1>
          <Link href="/study/aircraft">{aircraft.name} · Technical Study</Link>
            <span className="dashboard-profile"><Link href="/study/account">Profile</Link></span>
        </div>
        <Link className="dashboard-bell" href="/study/notifications" aria-label="Study reminders">
          <Bell size={20} aria-hidden="true" />{questions.some((question) => question.due) && <span aria-hidden="true" />}
        </Link>
      </header>

      <section className="dashboard-hero" aria-label="Continue learning">
        <div className="dashboard-hero-top">
          <p className="dashboard-kicker"><BookOpen size={17} aria-hidden="true" />Continue learning</p>
          {total > 0 && <p className="dashboard-hero-counter" aria-label={completed + ' of ' + total + ' questions completed'}>
            {String(completed).padStart(2, '0')} / {String(total).padStart(2, '0')}
          </p>}
        </div>
        <div className="dashboard-hero-copy">
          <p className="dashboard-hero-aircraft">{aircraft.name}</p>
          <h2>{module}</h2>
          <p className="dashboard-hero-detail">{ongoing ? 'Pick up where you left off.' : latest ? 'Session complete.' : total ? 'Choose a system to study.' : 'Published questions will appear here.'}</p>
          {total > 0 && <div className="dashboard-hero-progress">
            <div><span>{latest ? 'Module progress' : 'Question coverage'}</span><strong>{percent}%</strong></div>
            <div className="dashboard-hero-track" role="progressbar" aria-label={latest ? 'Module progress' : 'Question coverage'}
              aria-valuenow={percent} aria-valuetext={completed + ' of ' + total + ' questions completed'}>
              <span style={{ width: completed / total * 100 + '%' }} />
            </div>
          </div>}
        </div>
        <SystemIllustration system={module} />
        <div className="dashboard-hero-footer">
          <Link className="dashboard-cta" href={sessionUrl}>
            {ongoing ? isExam ? 'Resume exam' : 'Resume study' : latest ? 'View results' : 'Start study'}<ArrowRight size={18} aria-hidden="true" />
          </Link>
          {total > 0 && <p>{ongoing && !remaining && !isExam ? 'Review remaining items' : remaining + (remaining === 1 ? ' question left' : ' questions left')}</p>}
        </div>
      </section>

      <div className="dashboard-stats" aria-label="Study statistics">
        <Link className="dashboard-stat stat-readiness" href="/study/progress" title={readinessBasis}
          aria-label={`Readiness: ${readiness === null ? 'no estimate yet' : `${readiness}%`}. ${readinessBasis}`}>
          <Target size={20} aria-hidden="true" /><strong>{readiness === null ? '—' : `${readiness}%`}</strong><span>Readiness</span>
        </Link>
        <Link className="dashboard-stat stat-answered" href="/study/progress">
          <BookOpen size={20} aria-hidden="true" /><strong>{countFormatter.format(activity?.answered ?? 0)}</strong><span>Answered</span>
        </Link>
        <section className="dashboard-stat stat-streak" aria-label="Study streak">
          <Flame size={20} aria-hidden="true" /><strong>{streak} <small>{streak === 1 ? 'day' : 'days'}</small></strong><span>Study streak</span>
        </section>
      </div>

      <section className="dashboard-section" aria-labelledby="dashboard-quick">
        <h2 id="dashboard-quick">Quick access</h2>
        <div className="dashboard-quick">
          {quickLinks.map(({ title, detail, href, icon: Icon, color }) => (
            <Link className={`dashboard-tile tile-${color}`} key={href} href={href}>
              <Icon size={23} aria-hidden="true" /><strong>{title}</strong><span>{detail}</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="dashboard-section" aria-labelledby="dashboard-recommended">
        <div className="dashboard-section-heading">
          <h2 id="dashboard-recommended">Recommended for you</h2>
          <Link href={weak ? '/study/revision' : '/study/progress'}>View all</Link>
        </div>
        <Link className="dashboard-recommendation" href={weak ? '/study/revision' : '/study/systems'}>
          <TriangleAlert size={20} aria-hidden="true" />
          <div>
            <strong>{weak?.system ?? 'Start with an aircraft system'}</strong>
            <p>{weak ? `${weak.reason} · ${weak.mastery}% mastery` : 'Pick a system to start tracking your progress.'}</p>
            {weak && <p>{weak.entries.length} recommended questions</p>}
          </div>
          <ChevronRight size={19} aria-hidden="true" />
        </Link>
      </section>

      {scores.length > 0 && (
        <details className="dashboard-history panel">
          <summary>Recent exam scores</summary>
          <ul className="exam-scores">
            {scores.map((score, index) => (
              <li key={String(score.id)}>
                <Link href={`/study/exam/${score.id}`}>{index === 0 ? 'Latest exam' : `Exam ${index + 1} most recent`}</Link>
                <meter min={0} max={100} value={score.percent} aria-label={`Exam score ${score.percent}%`} />
                <span>{score.percent}% · {score.correct}/{score.total} correct</span>
              </li>
            ))}
          </ul>
          <h3>Latest exam by system</h3>
          <ul className="missed-list">
            {latestSystems.map((system) => <li key={system.name}>{system.name} · {system.correct}/{system.total} correct</li>)}
          </ul>
        </details>
      )}
    </main>
  );
}
