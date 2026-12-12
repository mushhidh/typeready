import Link from 'next/link';
import { notFound } from 'next/navigation';
import { parseId } from '../../../../lib/atr';
import { database } from '../../../../lib/database';
import { finalizeExpiredExams } from '../../../../lib/exams';
import { storedContent } from '../../../../lib/question-content';
import { learnerEmail } from '../../../../lib/study-learner';
import { visibleQuestionDocuments } from '../../../../lib/technical-documents';
import { gradeOptions } from '../../../../lib/question-bank';
import QuestionImage from '../../../questions/question-image';
import ReferenceLinks from '../../../reference-links';
import { saveExamAnswer, submitExam } from '../actions';
import ExamTimer from '../timer';

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ question?: string }> };

export default async function Exam({ params, searchParams }: Props) {
  const id = parseId((await params).id);
  const email = await learnerEmail();
  if (id === null || !email) notFound();
  await finalizeExpiredExams(email);
  const paper = await database().exam_papers.findFirst({
    where: { session_id: id, study_sessions: { learners: { email } } },
    include: {
      study_sessions: { select: { finished_at: true, aircraft_id: true, aircraft_types: { select: { name: true } } } },
      exam_items: { orderBy: { position: 'asc' } },
    },
  });
  if (!paper?.exam_items.length) notFound();
  const path = `/study/exam/${id}`;
  const aircraftName = paper.study_sessions.aircraft_types?.name;
  const regulations = paper.study_sessions.aircraft_id === null;
  const total = paper.exam_items.length;
  const answered = paper.exam_items.filter(({ option_id }) => option_id !== null).length;

  if (paper.study_sessions.finished_at) {
    const references = await visibleQuestionDocuments(paper.exam_items.map(({ question_id }) => question_id), paper.study_sessions.aircraft_id);
    const breakdown = new Map<string, { total: number; correct: number }>();
    const reviewed = paper.exam_items.map((item) => {
      const content = storedContent(item.content);
      const selected = (item.selected_options.length ? item.selected_options : item.option_id ? [item.option_id] : []).map(String);
      const correct = content ? gradeOptions(content.options, selected) === true : false;
      const row = breakdown.get(item.system_name) ?? { total: 0, correct: 0 };
      row.total++;
      row.correct += Number(correct);
      breakdown.set(item.system_name, row);
      return { item, content, correct, selected };
    });
    const score = reviewed.filter(({ correct }) => correct).length;
    return (
      <main className="shell bank">
        {aircraftName && <p className="eyebrow">{aircraftName}</p>}
        <h1>Exam results</h1>
        <p className="score">{score} / {total} correct · {Math.round(score / total * 100)}%</p>
        {paper.passing_score !== null && <p className={score * 100 >= paper.passing_score * total ? 'feedback-good' : 'feedback-weak'}>
          {score * 100 >= paper.passing_score * total ? 'Passed' : 'Below passing score'} · {paper.passing_score}% required
        </p>}
        <p>{total - answered} unanswered</p>
        <section className="panel">
          <h2>Results by system</h2>
          <ul className="missed-list">
            {[...breakdown].map(([system, row]) => <li key={system}>{system} · {row.correct}/{row.total} correct</li>)}
          </ul>
        </section>
        <section className="study-history">
          <h2>Answer review</h2>
          <ul className="question-list">
            {reviewed.map(({ item, content, correct, selected }) => content && (
              <li className="panel" key={item.position}>
                <details open={!correct}>
                  <summary>{item.position}. {content.prompt} · {item.option_id === null ? 'Unanswered' : correct ? 'Correct' : 'Incorrect'}</summary>
                  <ol type="A">{content.options.map((option) => (
                    <li key={option.id}>{option.text}{selected.includes(option.id) ? ' · Your answer' : ''}{option.correct ? ' · Correct answer' : ''}</li>
                  ))}</ol>
                  {content.explanation && <p>{content.explanation}</p>}
                  <ReferenceLinks original={content.reference} links={references.filter((link) => link.question_id === item.question_id)} />
                </details>
              </li>
            ))}
          </ul>
        </section>
        <nav className="study-links" aria-label="Exam follow-up">
          {regulations ? <Link href="/study/regulations">Back to regulations</Link> : <>
            <Link href="/study/readiness">Readiness Dashboard</Link>
            <Link href="/study/mistakes">Review mistakes</Link>
          </>}
        </nav>
      </main>
    );
  }

  const requested = Number((await searchParams).question ?? 1);
  const item = paper.exam_items.find(({ position }) => position === requested) ?? paper.exam_items[0];
  const content = storedContent(item.content);
  if (!content) notFound();
  const selected = (item.selected_options.length ? item.selected_options : [item.option_id]).map(String);
  return (
    <main className="shell bank">
      <div className="history-row">
        <Link href={regulations ? '/study/regulations' : '/study/exam'}>Back to exams</Link>
        {paper.deadline_at ? <ExamTimer remainingMs={Math.max(0, paper.deadline_at.getTime() - Date.now())} /> : <strong>Unlimited time</strong>}
      </div>
      <p className="eyebrow">{aircraftName ? `${aircraftName} · ` : ''}Exam · {answered} of {total} answered</p>
      <nav className="exam-nav" aria-label="Exam questions">
        {paper.exam_items.map((question) => (
          <Link key={question.position} href={`${path}?question=${question.position}`} aria-current={question.position === item.position ? 'page' : undefined}
            data-answered={question.option_id !== null} aria-label={`Question ${question.position}${question.flagged ? ', flagged' : ''}${question.option_id !== null ? ', answered' : ''}`}>
            {question.position}{question.flagged ? ' ⚑' : ''}
          </Link>
        ))}
      </nav>
      <p className="eyebrow">{item.system_name} · Question {item.position} of {total}</p>
      <h1 className="study-prompt">{content.prompt}</h1>
      <QuestionImage id={item.question_id} />
      <form action={saveExamAnswer} className="panel field-stack" key={item.position}>
        <input type="hidden" name="exam" value={String(id)} />
        <input type="hidden" name="shownAt" value={Date.now()} />
        <input type="hidden" name="position" value={item.position} />
        <fieldset className="answer-list">
          <legend>{content.type === 'multiple' ? 'Select all correct answers' : 'Choose an answer'}</legend>
          {content.options.map(({ id, text }) => (
            <label key={id}><input type={content.type === 'multiple' ? 'checkbox' : 'radio'} name="option" value={id} defaultChecked={selected.includes(id)} /> {text}</label>
          ))}
        </fieldset>
        <label className="inline-choice"><input type="checkbox" name="flagged" value="yes" defaultChecked={item.flagged} /> Flag for review</label>
        <div className="study-links">
          <button className="button" name="intent" value="next">{item.position < total ? 'Save and next' : 'Save answer'}</button>
          <button className="button secondary-button" name="intent" value="clear">Clear answer</button>
        </div>
      </form>
      <form action={submitExam} className="panel field-stack study-next">
        <input type="hidden" name="exam" value={String(id)} />
        <label className="inline-choice"><input type="checkbox" name="confirm" value="yes" required /> Submit with the answers saved so far</label>
        <button className="button">Submit exam</button>
      </form>
    </main>
  );
}
