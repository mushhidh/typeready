import { ArrowRight, Bell, BookOpen, ChevronRight, CircleCheck, CircleHelp, CircleX, ClipboardCheck, Flame, Layers, Target, TriangleAlert } from 'lucide-react';
import type { CSSProperties } from 'react';
import AnimatedCount from './animated-count';
import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import SystemIllustration from './system-illustration';
import { database } from '../../../lib/database';
import { questionProgress, recentExamScores } from '../../../lib/learning-progress';
import { studyReadiness } from '../../../lib/adaptive-learning';
import { studyRecommendations } from '../../../lib/study-priority';
import { studyLearner } from '../../../lib/study-learner';
import { appPath } from '../../../lib/app-path';
import './dashboard.css';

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
  const learner = await studyLearner();
  const aircraft = await selectedAircraft();
  const email = learner.email;
  const questions = await questionProgress(email, aircraft.id);
  const db = database();
  const [latest, scores, activities] = await Promise.all([
    email ? db.study_sessions.findFirst({
      where: { learners: { email }, aircraft_id: aircraft.id, question_ids: { isEmpty: false } },
      select: {
        id: true, mode: true, finished_at: true, subjects: { select: { name: true } }, question_ids: true,
        _count: { select: { attempts: { where: { is_retry: false } } } },
        exam_papers: { select: { _count: { select: { exam_items: { where: { option_id: { not: null } } } } } } },
      },
      orderBy: { id: 'desc' },
    }) : null,
    recentExamScores(email, aircraft.id),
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
  const { score: readiness, attempted, minimum } = studyReadiness(questions, scores);
  const missed = questions.filter(({ recovery }) => recovery.unresolved).length;
  const modules = new Set(questions.map(question => question.subjectId)).size;
  const coverage = questions.length ? Math.round(attempted / questions.length * 100) : 0;
  const [weak] = studyRecommendations(questions);
  const latestSystems = scores.length ? await db.$queryRaw<{ name: string; total: number; correct: number }[]>`
    SELECT i.system_name AS name, count(*)::integer AS total,
           (count(*) FILTER (WHERE a.is_correct))::integer AS correct
    FROM exam_items i
    LEFT JOIN attempts a ON a.session_id = i.session_id AND a.question_id = i.question_id
    WHERE i.session_id = ${scores[0].id}
    GROUP BY i.system_name ORDER BY i.system_name
  ` : [];
  const readinessBasis = !minimum ? 'No published questions' : readiness === null
    ? `Building baseline · ${attempted} of ${minimum} distinct questions answered`
    : `${attempted} of ${questions.length} questions attempted across the bank`;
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
    { title: 'Study Mode', detail: 'Learn at your pace', href: '/study', icon: BookOpen, color: 'blue' },
    { title: 'Exam Mode', detail: 'Test your knowledge', href: '/study/exam', icon: ClipboardCheck, color: 'red' },
    { title: 'Wrong Answers', detail: 'Review and improve', href: '/study/mistakes', icon: CircleX, color: 'mistakes' },
    { title: 'Flashcards', detail: 'Recall and reinforce', href: '/study/flashcards', icon: Layers, color: 'green' },
  ];

  return (
    <main className="shell readiness dashboard" aria-label="Readiness Dashboard">
      <header className="dashboard-greeting">
        <div className="dashboard-aircraft-scene" aria-hidden="true"
          style={{ '--aircraft-art': `url("${appPath('/aircraft/dashboard-atr.webp')}")` } as CSSProperties} />
        <svg className="dashboard-header-wave" viewBox="0 0 420 62" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="dashboard-wave-gradient"><stop stopColor="#67c9e8" /><stop offset="1" stopColor="#6bc36b" /></linearGradient></defs>
          <path fill="url(#dashboard-wave-gradient)" d="M0 35C106 94 236-6 420 4V31C298-9 142 95 0 35Z" />
        </svg>
        <div>
          <p>{greeting}, Captain</p>
          <h1>{learner?.display_name ?? 'TypeReady'}</h1>
          <Link href="/study/aircraft">{aircraft.name} · Technical Study</Link>
            <span className="dashboard-profile"><Link href="/study/account">Profile <ArrowRight size={16} aria-hidden="true" /></Link></span>
        </div>
        <Link className="dashboard-bell" href="/study/notifications" aria-label="Study reminders">
          <Bell size={20} aria-hidden="true" />{questions.some((question) => question.due) && <span aria-hidden="true" />}
        </Link>
      </header>

      <section className="dashboard-hero" aria-label="Continue learning">
        <svg className="dashboard-hero-waves" viewBox="0 0 600 170" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 172C188 187 220 65 435 74C527 78 567 42 600 0V170Z" />
          <path d="M0 172C215 196 262 95 435 92C536 90 574 58 600 26V170Z" />
        </svg>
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
            <div><strong>{percent}%</strong></div>
            <div className="dashboard-hero-track" role="progressbar" aria-label={latest ? 'Module progress' : 'Question coverage'}
              aria-valuenow={percent} aria-valuetext={completed + ' of ' + total + ' questions completed'}>
              <span style={{ width: completed / total * 100 + '%' }} />
            </div>
          </div>}
        </div>
        <SystemIllustration system={module} />
        <div className="dashboard-hero-footer">
          <Link className="dashboard-cta" href={sessionUrl}>
            {ongoing ? isExam ? 'Resume Exam' : 'Resume Study' : latest ? 'View Results' : 'Start Studying'}<ArrowRight size={20} aria-hidden="true" />
          </Link>
          {total > 0 && <p>{ongoing && !remaining && !isExam ? 'Review remaining items' : remaining + (remaining === 1 ? ' question left' : ' questions left')}</p>}
        </div>
      </section>

      <div className="dashboard-stats" aria-label="Study statistics">
        <Link className="dashboard-stat stat-readiness" href="/study/progress" title={readinessBasis}
          aria-label={`Readiness: ${readiness === null ? 'no estimate yet' : `${readiness}%`}. ${readinessBasis}`}>
          <Target size={20} aria-hidden="true" />
          <Target className="dashboard-stat-watermark" aria-hidden="true" />
          {readiness !== null && <svg className="dashboard-readiness-gauge" viewBox="0 0 40 40" aria-hidden="true">
            <circle cx="20" cy="20" r="17" /><circle className="dashboard-gauge-fill" cx="20" cy="20" r="17" pathLength="100"
              style={{ '--dash-offset': 100 - readiness } as CSSProperties} />
          </svg>}
          <strong>{!minimum ? '—' : readiness === null ? `${attempted}/${minimum}` : `${readiness}%`}</strong>
          <span>{minimum && readiness === null ? 'Building baseline' : 'Readiness'}</span>
        </Link>
        <Link className="dashboard-stat stat-answered" href="/study/progress">
          <BookOpen size={20} aria-hidden="true" /><BookOpen className="dashboard-stat-watermark" aria-hidden="true" />
          <AnimatedCount value={activity?.answered ?? 0} /><span>Answered</span>
        </Link>
        <section className="dashboard-stat stat-streak" aria-label="Study streak">
          <Flame size={20} aria-hidden="true" /><ClipboardCheck className="dashboard-stat-watermark" aria-hidden="true" />
          <strong>{streak} <small>{streak === 1 ? 'day' : 'days'}</small></strong><span>Study streak</span>
        </section>
      </div>

      <section className="dashboard-section" aria-labelledby="dashboard-quick">
        <h2 id="dashboard-quick">Quick Access</h2>
        <div className="dashboard-quick">
          {quickLinks.map(({ title, detail, href, icon: Icon, color }) => (
            <Link className={`dashboard-tile tile-${color}`} key={href} href={href}>
              <Icon size={23} aria-hidden="true" /><strong>{title}{color === 'mistakes' && missed > 0 && <small>{missed}</small>}</strong><span>{detail}</span>
              <ArrowRight className="dashboard-tile-arrow" size={17} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      <section className="dashboard-section" aria-labelledby="dashboard-progress-heading">
        <div className="dashboard-section-heading">
          <h2 id="dashboard-progress-heading">Your Progress</h2><Link href="/study/progress">View All <ArrowRight size={15} aria-hidden="true" /></Link>
        </div>
        <div className="dashboard-overall">
          <div className="dashboard-overall-gauge">
            <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17" />
              <circle className="dashboard-gauge-fill" cx="20" cy="20" r="17" pathLength="100" style={{ '--dash-offset': 100 - coverage } as CSSProperties} />
            </svg>
            <div><strong>{coverage}%</strong><small>Overall<br />Progress</small></div>
          </div>
          <div><BookOpen aria-hidden="true" /><strong>{countFormatter.format(modules)}</strong><small>Modules</small></div>
          <div><CircleHelp aria-hidden="true" /><strong>{countFormatter.format(questions.length)}</strong><small>Questions</small></div>
          <div><CircleCheck aria-hidden="true" /><strong>{countFormatter.format(attempted)}</strong><small>Answered</small></div>
        </div>
      </section>

      <section className="dashboard-section" aria-labelledby="dashboard-recommended">
        <div className="dashboard-section-heading">
          <h2 id="dashboard-recommended">Recommended for you</h2>
          <Link href={weak ? '/study/revision' : '/study/progress'}>View all</Link>
        </div>
        <Link className="dashboard-recommendation" data-priority={Boolean(weak)} href={weak ? '/study/revision' : '/study/systems'}>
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
