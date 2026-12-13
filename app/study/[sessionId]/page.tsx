import Link from 'next/link';
import { notFound } from 'next/navigation';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { storedContent } from '../../../lib/question-content';
import { learnerEmail } from '../../../lib/study-learner';
import { visibleQuestionDocuments } from '../../../lib/technical-documents';
import QuestionImage from '../../questions/question-image';
import ReportButton from '../report-button';
import ReferenceLinks from '../../reference-links';
import { sessionOptionOrder } from '../../../lib/study-experience';
import { revisionQueue } from '../../../lib/adaptive-learning';
import { questionProgress } from '../../../lib/learning-progress';
import { KnowledgeProfile } from '../revision/knowledge-profile';
import { ConfidenceChoices } from '../revision/confidence-choices';
import { Bookmark, ChevronLeft, ChevronRight, CircleCheck, CircleX } from 'lucide-react';
import { allSystemsFocus } from '../../../lib/all-systems-study';
import { saveQuestionPersonal, submitAnswer } from '../actions';

type Props = {
  params: Promise<{ sessionId: string }>;
  searchParams: Promise<{ review?: string | string[]; attempt?: string }>;
};

export default async function StudySession({ params, searchParams }: Props) {
  const sessionId = parseId((await params).sessionId);
  const email = await learnerEmail();
  if (sessionId === null || !email) notFound();

  const db = database();
  const session = await db.study_sessions.findFirst({
    where: { id: sessionId, mode: { in: ['study', 'revision'] }, learners: { email } },
    select: {
      question_ids: true,
      finished_at: true,
      mode: true,
      revision_kind: true,
      study_focus: true,
      shuffle_answers: true,
      learner_id: true,
      aircraft_id: true,
      subject_id: true,
      aircraft_types: { select: { name: true } },
      subjects: { select: { name: true, aircraft_id: true } },
      attempts: {
        orderBy: { id: 'asc' },
        select: {
          id: true,
          is_retry: true,
          question_id: true,
          option_id: true,
          selected_options: true,
          is_correct: true,
          feedback_snapshot: true,
          confidence: true,
          questions: { select: { prompt: true } },
        },
      },
    },
  });
  if (!session || !session.question_ids.length) notFound();

  const base = `/study/${sessionId}`;
  const revision = session.mode === 'revision';
  const allSystems = session.aircraft_id !== null && session.subject_id === null && session.study_focus === allSystemsFocus;
  const systemName = session.subjects?.name ?? (allSystems ? 'All aircraft systems' : 'Mixed systems');
  const regulations = session.subjects?.aircraft_id === null || (session.aircraft_id === null && session.study_focus === 'All regulations topics');
  const studyHeading = [regulations ? 'Rules & Regulations' : session.aircraft_types?.name, systemName, allSystems ? null : session.study_focus].filter(Boolean).join(' · ');
  const smart = session.revision_kind === 'smart';
  const total = session.question_ids.length;
  const queue = revisionQueue(session.question_ids, session.attempts);
  const answered = queue.answered;
  const query = await searchParams;
  const reviewId = parseId(query.review);
  const attemptId = parseId(query.attempt);
  const review = session.attempts.find((attempt) => attemptId ? attempt.id === attemptId : attempt.question_id === reviewId && !attempt.is_retry);
  const questionId = review?.question_id ?? queue.next;
  const retry = review?.is_retry ?? queue.isRetry;

  if (!review && session.finished_at) {
    const missed = session.attempts.filter((attempt) => !attempt.is_correct && !attempt.is_retry);
    return (
      <main className="shell bank">
        <p className="eyebrow">{studyHeading}</p>
        <h1>Session results</h1>
        <p className="score">{total - missed.length} / {total} correct</p>
        <section className="panel">
          <h2>Missed questions</h2>
          {missed.length ? (
            <ul className="missed-list">
              {missed.map((attempt) => (
                <li key={String(attempt.question_id)}>
                  <Link href={`${base}?review=${attempt.question_id}`}>{storedContent(attempt.feedback_snapshot)?.prompt ?? attempt.questions.prompt}</Link>
                </li>
              ))}
            </ul>
          ) : <p>You answered every question correctly.</p>}
        </section>
        <div className="study-links">
          {!regulations && <Link className="button" href="/study/progress">View progress</Link>}
          <Link href={regulations ? '/study/regulations' : allSystems ? '/study/systems' : smart ? '/study/revision' : revision || missed.length ? '/study/mistakes' : '/study'}>
            {regulations ? 'Back to regulations' : allSystems ? 'Back to aircraft systems' : smart ? 'Smart Revision' : revision || missed.length ? 'Review mistakes' : 'Choose another system'}
          </Link>
        </div>
      </main>
    );
  }

  if (questionId === undefined) notFound();
  const savedFeedback = review ? storedContent(review.feedback_snapshot) : null;
  const question = await db.questions.findUnique({
    where: { id: questionId },
    select: {
      prompt: true,
      content_version: true,
      difficulty: true,
      question_type: true,
      explanation: Boolean(review),
      source_reference: true,
      answer_options: {
        orderBy: { id: 'asc' },
        select: { id: true, answer_text: true, is_correct: Boolean(review) },
      },
    },
  });
  if (!question && !savedFeedback) notFound();
  const prompt = savedFeedback?.prompt ?? question?.prompt;
  const explanation = savedFeedback ? savedFeedback.explanation : question?.explanation;
  const reference = savedFeedback ? savedFeedback.reference : question?.source_reference;
  const references = await visibleQuestionDocuments([questionId], session.aircraft_id);
  const storedOptions = savedFeedback?.options ?? question?.answer_options.map(({ id, answer_text, is_correct }) =>
    ({ id: String(id), text: answer_text, correct: is_correct })) ?? [];
  const type = savedFeedback?.type ?? question?.question_type ?? 'single';
  const selected = new Set((review?.selected_options.length ? review.selected_options : [review?.option_id]).map(String));
  const position = session.question_ids.indexOf(questionId) + 1;
  const knowledge = review && session.aircraft_id ? (await questionProgress(email, session.aircraft_id)).find((entry) => entry.questionId === questionId) : undefined;
  const questionSystem = session.subject_id ?? knowledge?.subjectId;
  const options = session.shuffle_answers ? sessionOptionOrder(storedOptions, sessionId) : storedOptions;
  const [personal] = await db.$queryRaw<{ bookmarked: boolean | null; note: string | null; reported: boolean }[]>`
    SELECT p.bookmarked, p.note, EXISTS (
      SELECT 1 FROM question_reports WHERE learner_id = ${session.learner_id}
        AND question_id = ${questionId} AND resolved_at IS NULL
    ) AS reported
    FROM (SELECT 1) AS current_question
    LEFT JOIN question_personal p ON p.learner_id = ${session.learner_id} AND p.question_id = ${questionId}
  `;
  const previous = position > 1 ? session.question_ids[position - 2] : undefined;
  const previousUrl = previous !== undefined && session.attempts.some(attempt => attempt.question_id === previous && !attempt.is_retry)
    ? base + '?review=' + previous : null;
  const nextReview = !retry && position < answered ? session.question_ids[position] : undefined;
  const difficulty = question?.difficulty;
  const personalIds = <>
    <input type="hidden" name="session" value={String(sessionId)} />
    <input type="hidden" name="question" value={String(questionId)} />
    <input type="hidden" name="attempt" value={review ? String(review.id) : ''} />
    <input type="hidden" name="review" value={review ? 'yes' : ''} />
  </>;

  return (
    <main className="shell bank study-screen experience-screen">
      <header className="question-top">
        <Link href="/study/readiness" className="icon-button" aria-label="Back to Home"><ChevronLeft aria-hidden="true" /></Link>
        <div><strong>{smart ? 'Smart Revision' : revision ? 'Mistake review' : 'Study Mode'}</strong><span>{systemName}</span></div>
        <form action={saveQuestionPersonal}>{personalIds}
          <button className="icon-button" name="bookmark" value={personal?.bookmarked ? 'no' : 'yes'} aria-label={personal?.bookmarked ? 'Remove bookmark' : 'Bookmark question'}>
            <Bookmark aria-hidden="true" fill={personal?.bookmarked ? 'currentColor' : 'none'} />
          </button>
        </form>
      </header>
      <div className="study-screen-meta"><span>{retry ? 'Memory retry' : 'Question ' + position + ' of ' + total}</span><span>{Math.round(answered / total * 100)}% completed</span></div>
      <progress className="study-progress" value={answered} max={total} aria-label="Questions answered" />
      <p className="eyebrow">{session.study_focus || systemName}{difficulty ? ' · ' + (difficulty <= 2 ? 'Easy' : difficulty === 3 ? 'Medium' : 'Hard') : ' · Unrated'}</p>
      <div className="prompt-with-report">
        <h1 className="study-prompt">{prompt}</h1>
        <ReportButton key={String(questionId)} session={String(sessionId)} question={String(questionId)} reported={personal.reported} />
      </div>
      <QuestionImage id={questionId} />
      {review ? (
          <ol className="study-choices">
            {options.map((option, index) => (
              <li key={option.id} data-correct={Boolean(option.correct)} data-selected={selected.has(option.id)}>
                <span className="choice-letter">{String.fromCharCode(65 + index)}</span><span>{option.text}
                {option.correct && !selected.has(option.id) && <small>Correct answer</small>}</span>
                {selected.has(option.id) && (option.correct
                  ? <CircleCheck className="study-answer-result" size={23} role="img" aria-label="Your answer is correct" />
                  : <CircleX className="study-answer-result" size={23} role="img" aria-label="Your answer is incorrect" />)}
              </li>
            ))}
          </ol>
      ) : (
        <form action={submitAnswer} className="study-answer-form" key={String(questionId) + ':' + retry}>
          <input type="hidden" name="session" value={String(sessionId)} />
          <input type="hidden" name="question" value={String(questionId)} />
          <input type="hidden" name="version" value={String(question?.content_version)} />
          <input type="hidden" name="retry" value={retry ? 'yes' : ''} />
          <input type="hidden" name="shownAt" value={Date.now()} />
          <fieldset className="study-choices" aria-label={type === 'multiple' ? undefined : 'Answer choices'}>
            {type === 'multiple' && <legend>Select all correct answers</legend>}
            {options.map((option, index) => (
              <label key={option.id}>
                <input name="option" type={type === 'multiple' ? 'checkbox' : 'radio'} value={option.id} required={type !== 'multiple'} />
                <span className="choice-letter">{String.fromCharCode(65 + index)}</span><span>{option.text}</span>
              </label>
            ))}
          </fieldset>
          <ConfidenceChoices />
        </form>
      )}
      {review && <div>
        {!regulations && <nav className="study-links"><Link href={'/study/tutor?question=' + questionId}>Ask the Tutor</Link><Link href={questionSystem ? '/study/systems?system=' + questionSystem : '/study/systems'}>System diagrams and concepts</Link></nav>}
        {knowledge && <section className="experience-card adaptive-decision">
          <h3>{retry ? 'Practice retry' : !review.is_correct ? review.confidence === 'confident' ? 'High-priority misconception' : 'Review this again'
            : review.confidence === 'guessing' || review.confidence === 'unsure' ? 'Knowledge not yet secured' : 'Knowledge reinforced'}</h3>
          {retry ? <p>Your first result remains in the session score. Independent review is still scheduled.</p>
            : !review.is_correct && <p>This question returns after the remaining questions in this session.</p>}
          <KnowledgeProfile question={knowledge} />
        </section>}
      </div>}
      <nav className="study-question-navigation" aria-label="Study question navigation">
        {previousUrl ? <Link className="icon-button" href={previousUrl} aria-label="Previous question" title="Previous question">
          <ChevronLeft aria-hidden="true" />
        </Link> : <button className="icon-button" type="button" aria-label="Previous question" disabled><ChevronLeft aria-hidden="true" /></button>}
        <div className="study-question-reference" hidden={!review}>
          <ReferenceLinks key={String(questionId)} original={reference} links={references} compact />
        </div>
        {review ? <Link className="icon-button" href={nextReview ? base + '?review=' + nextReview : base}
          aria-label={session.finished_at && !nextReview ? 'View session results' : 'Next question'}
          title={session.finished_at && !nextReview ? 'View session results' : 'Next question'}>
          <ChevronRight aria-hidden="true" />
        </Link> : <button className="icon-button" type="button" aria-label="Next question" disabled><ChevronRight aria-hidden="true" /></button>}
      </nav>
      {review && explanation && <details className="panel study-explanation">
        <summary>Explanation</summary><p>{explanation}</p>
      </details>}
      <details className="panel question-notes">
        <summary>Personal notes{personal?.note ? ' · saved' : ''}</summary>
        <form className="tools-form" action={saveQuestionPersonal}>
          {personalIds}
          <label>Your note<textarea name="note" rows={4} maxLength={2000} defaultValue={personal.note ?? ''} /></label>
          <button className="button secondary-button">Save note</button>
        </form>
      </details>
    </main>
  );
}
