'use server';

import { notFound, redirect } from 'next/navigation';
import { selectedAircraft } from '../../lib/aircraft';
import { parseId } from '../../lib/atr';
import { database } from '../../lib/database';
import { learnerEmail, studyLearner } from '../../lib/study-learner';
import { questionProgress } from '../../lib/learning-progress';
import { revisionPlan } from '../../lib/revision';
import { revisionLimits, revisionQueue, reviewPlan } from '../../lib/adaptive-learning';
import { revisionPreferences } from '../../lib/revision-preferences';
import { studyRecommendations } from '../../lib/study-priority';
import { gradeOptions } from '../../lib/question-bank';
import { questionContent } from '../../lib/question-content';
import { recordAttempt } from '../../lib/record-attempt';
import { shuffle, studyConfidence, validResponseTime } from '../../lib/study-experience';
import { resolveFocus } from '../../lib/study-focus';
import { activeAllSystems, activeRegulationsStudy, allSystemsFocus, allRegulationsFocus } from '../../lib/all-systems-study';

export async function startAllSystems() {
  return startBankStudy(false);
}

async function startBankStudy(regulations: boolean) {
  const aircraft = regulations ? null : await selectedAircraft();
  const learner = await studyLearner();
  const id = await database().$transaction(async tx => {
    await tx.$queryRaw`SELECT id FROM learners WHERE id = ${learner.id} FOR UPDATE`;
    const existing = await tx.study_sessions.findFirst({
      where: { ...(aircraft ? activeAllSystems(aircraft.id) : activeRegulationsStudy), learner_id: learner.id },
      select: { id: true }, orderBy: { id: 'desc' },
    });
    if (existing) return existing.id;
    const questions = await tx.questions.findMany({
      where: { status: 'published', regulations, ...(aircraft && { question_applicability: { some: { aircraft_id: aircraft.id } } }) },
      select: { id: true }, orderBy: { id: 'asc' },
    });
    if (!questions.length) return null;
    const session = await tx.study_sessions.create({
      data: { learner_id: learner.id, aircraft_id: aircraft?.id ?? null, mode: 'study', study_focus: regulations ? allRegulationsFocus : allSystemsFocus,
        question_ids: shuffle(questions.map(question => question.id)) },
      select: { id: true },
    });
    return session.id;
  });
  redirect(id === null ? (regulations ? '/study/regulations' : '/study/systems') : '/study/' + id);
}

async function openSession(
  learnerId: bigint, aircraftId: bigint | null, subjectId: bigint | null, questionIds: bigint[],
  context: { mode: 'study'; focus?: string; shuffleAnswers?: boolean } | { mode: 'revision'; kind: 'mistakes' | 'smart' },
) {
  const session = await database().study_sessions.create({
    data: {
      learner_id: learnerId, aircraft_id: aircraftId, subject_id: subjectId,
      mode: context.mode, question_ids: questionIds,
      study_focus: context.mode === 'study' ? context.focus : undefined,
      shuffle_answers: context.mode === 'study' && Boolean(context.shuffleAnswers),
      revision_kind: context.mode === 'revision' ? context.kind : undefined,
    },
    select: { id: true },
  });
  redirect(`/study/${session.id}`);
}

export async function startStudy(form: FormData) {
  if (form.get('bank') === 'regulations') {
    if (form.get('scope') === 'all') return startBankStudy(true);
    const focus = form.get('regulationFocus');
    const [subject, subtopic, concept] = typeof focus === 'string' ? focus.split('\u001f') : [form.get('subject')];
    const subjectId = parseId(subject);
    if (!subjectId) redirect('/study/regulations?notice=filter');
    const email = await learnerEmail();
    const filter = form.get('filter');
    const rawDifficulty = form.get('difficulty');
    const difficulty = Number(rawDifficulty);
    const db = database();
    const history = email && (filter === 'unanswered' || filter === 'incorrect')
      ? await db.$queryRaw<{ question_id: bigint }[]>`
        SELECT DISTINCT a.question_id FROM attempts a JOIN study_sessions s ON s.id = a.session_id
        JOIN learners l ON l.id = s.learner_id JOIN questions q ON q.id = a.question_id AND q.knowledge_version = a.knowledge_version
        WHERE l.email = ${email} AND q.regulations AND NOT a.is_retry AND (${filter} <> 'incorrect' OR NOT a.is_correct)
      ` : [];
    const bookmarks = email && filter === 'bookmarked' ? await db.$queryRaw<{ question_id: bigint }[]>`
      SELECT p.question_id FROM question_personal p JOIN learners l ON l.id = p.learner_id
      WHERE l.email = ${email} AND p.bookmarked
    ` : [];
    const questions = await db.questions.findMany({
      where: { subject_id: subjectId ?? undefined, regulations: true, status: 'published',
        subtopic: typeof subtopic === 'string' && subtopic ? subtopic : undefined,
        regulation_concept: typeof concept === 'string' && concept ? concept : undefined,
        difficulty: rawDifficulty === 'unrated' ? null : Number.isInteger(difficulty) && difficulty >= 1 && difficulty <= 5 ? difficulty : undefined,
        id: filter === 'unanswered' ? { notIn: history.map(row => row.question_id) }
          : filter === 'incorrect' ? { in: history.map(row => row.question_id) }
          : filter === 'bookmarked' ? { in: bookmarks.map(row => row.question_id) } : undefined,
      },
      select: { id: true }, orderBy: { id: 'asc' },
    });
    if (!questions.length) redirect('/study/regulations?notice=filter#regulations-focus');
    const learner = await studyLearner();
    const ids = questions.map(({ id }) => id);
    await openSession(learner.id, null, subjectId, form.get('shuffleQuestions') === 'yes' ? shuffle(ids) : ids, {
      mode: 'study', focus: typeof concept === 'string' && concept ? concept
        : typeof subtopic === 'string' && subtopic ? subtopic : undefined,
      shuffleAnswers: form.get('shuffleAnswers') === 'yes',
    });
  }
  const rawFocus = form.get('focus');
  const focus = rawFocus ? await resolveFocus(rawFocus) : null;
  if (rawFocus && !focus) redirect('/study?notice=filter');
  const subjectId = focus?.subjectId ?? parseId(form.get('subject'));
  if (subjectId === null) redirect('/study');

  const db = database();
  const aircraft = await selectedAircraft();
  const rawDifficulty = form.get('difficulty');
  const difficulty = Number(rawDifficulty);
  const filter = form.get('filter');
  const email = await learnerEmail();
  const history = email && (filter === 'unanswered' || filter === 'incorrect')
    ? await questionProgress(email, aircraft.id) : [];
  const excluded = new Set(history.filter((question) => question.firstCorrect !== null).map((question) => question.questionId));
  const incorrect = new Set(history.filter((question) => question.misses > 0).map((question) => question.questionId));
  const questions = await db.questions.findMany({
    where: {
      status: 'published',
      difficulty: rawDifficulty === 'unrated' ? null : Number.isInteger(difficulty) && difficulty >= 1 && difficulty <= 5 ? difficulty : undefined,
      question_applicability: { some: {
        aircraft_id: aircraft.id, subject_id: subjectId,
        ...(focus ? { subtopic_id: focus.subtopicId, concept_id: focus.conceptId ?? undefined } : {}),
      } },
    },
    orderBy: { id: 'asc' },
    select: { id: true },
  });
  const bookmarks = filter === 'bookmarked' && email ? await db.$queryRaw<{ question_id: bigint }[]>`
    SELECT question_id FROM question_personal JOIN learners ON learners.id = learner_id
    WHERE email = ${email} AND bookmarked
  ` : [];
  const bookmarked = new Set(bookmarks.map(({ question_id }) => question_id));
  const ids = questions.map(({ id }) => id).filter((id) =>
    filter === 'unanswered' ? !excluded.has(id) : filter === 'incorrect' ? incorrect.has(id) : filter === 'bookmarked' ? bookmarked.has(id) : true);
  if (!ids.length) redirect('/study?notice=filter');

  const learner = await studyLearner();
  await openSession(learner.id, aircraft.id, subjectId, form.get('shuffleQuestions') === 'yes' ? shuffle(ids) : ids,
    { mode: 'study', focus: focus?.label, shuffleAnswers: form.get('shuffleAnswers') === 'yes' });
}

export async function startMistakeReview(form: FormData) {
  const email = await learnerEmail();
  const subjectId = parseId(form.get('subject'));
  if (!email || subjectId === null) redirect('/study/mistakes');
  const rawConcept = form.get('concept');
  const conceptId = parseId(rawConcept);
  if (rawConcept !== null && rawConcept !== 'unclassified' && conceptId === null) redirect('/study/mistakes');

  const learner = await database().learners.findUnique({ where: { email }, select: { id: true } });
  if (!learner) redirect('/study/mistakes');
  const aircraft = await selectedAircraft();
  const questions = (await questionProgress(email, aircraft.id))
    .filter((question) => question.subjectId === subjectId && question.recovery.unresolved && (form.get('recurring') !== 'yes' || question.recovery.recurring) &&
      (rawConcept === null || question.conceptId === conceptId));
  if (!questions.length) redirect('/study/mistakes');

  await openSession(learner.id, aircraft.id, subjectId, questions.map(({ questionId }) => questionId), { mode: 'revision', kind: 'mistakes' });
}

export async function startSmartRevision(form: FormData) {
  const email = await learnerEmail();
  const subjectId = parseId(form.get('subject'));
  if (form.get('plan') === 'daily') {
    const aircraft = await selectedAircraft();
    const [questions, preferences] = await Promise.all([
      questionProgress(email, aircraft.id), revisionPreferences(email, aircraft.id),
    ]);
    const plan = reviewPlan(questions, preferences.question_limit, preferences.include_new);
    if (!plan.entries.length) redirect('/study/revision');
    const learner = await studyLearner();
    const id = await database().$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM learners WHERE id = ${learner.id} FOR UPDATE`;
      const existing = await tx.study_sessions.findFirst({
        where: { learner_id: learner.id, aircraft_id: aircraft.id, subject_id: null, mode: 'revision', revision_kind: 'smart', finished_at: null },
        select: { id: true }, orderBy: { id: 'desc' },
      });
      if (existing) return existing.id;
      return (await tx.study_sessions.create({
        data: { learner_id: learner.id, aircraft_id: aircraft.id, mode: 'revision', revision_kind: 'smart',
          question_ids: plan.entries.map((question) => question.questionId) },
        select: { id: true },
      })).id;
    });
    redirect('/study/' + id);
  }
  if (!email || subjectId === null) redirect('/study/revision');
  const learner = await database().learners.findUnique({ where: { email }, select: { id: true } });
  if (!learner) redirect('/study/revision');
  const aircraft = await selectedAircraft();
  const questions = await questionProgress(email, aircraft.id);
  const chosen = form.get('recommended') === 'yes'
    ? studyRecommendations(questions).find((entry) => entry.subject === subjectId)?.entries
    : revisionPlan(questions).groups.find((entry) => entry.subjectId === subjectId)?.questions;
  if (!chosen?.length) redirect('/study/revision');
  await openSession(learner.id, aircraft.id, subjectId, chosen.map(({ questionId }) => questionId), { mode: 'revision', kind: 'smart' });
}

export async function submitAnswer(form: FormData) {
  const sessionId = parseId(form.get('session'));
  const questionId = parseId(form.get('question'));
  const options = form.getAll('option').map(parseId);
  const optionId = options[0];
  const email = await learnerEmail();
  if (sessionId === null || questionId === null || !optionId || options.some((option) => option === null) || !email) notFound();

  const result = await database().$transaction(async (tx) => {
    // Serialize answer submissions for this session, including double clicks and retries.
    const locked = await tx.$queryRaw<{ id: bigint }[]>`
      SELECT s.id FROM study_sessions s JOIN learners l ON l.id = s.learner_id
      WHERE s.id = ${sessionId} AND s.mode IN ('study', 'revision') AND l.email = ${email}
      FOR UPDATE OF s
    `;
    if (!locked.length) return null;
    const session = await tx.study_sessions.findUniqueOrThrow({
      where: { id: sessionId },
      select: { learner_id: true, question_ids: true, finished_at: true, attempts: { select: { id: true, question_id: true, is_correct: true, is_retry: true } } },
    });
    const isRetry = form.get('retry') === 'yes';
    const existing = session.attempts.find((attempt) => attempt.question_id === questionId && attempt.is_retry === isRetry);
    if (existing) return existing.id;
    const queue = revisionQueue(session.question_ids, session.attempts);
    if (session.finished_at || queue.next !== questionId || queue.isRetry !== isRetry) return false;

    const lockedQuestion = await tx.$queryRaw<{ content_version: number }[]>`
      SELECT content_version FROM questions WHERE id = ${questionId} FOR SHARE
    `;
    if (!lockedQuestion.length || String(lockedQuestion[0].content_version) !== form.get('version')) return false;
    const question = await tx.questions.findUniqueOrThrow({
      where: { id: questionId },
      select: {
        prompt: true, explanation: true, source_reference: true, question_type: true, knowledge_version: true,
        answer_options: { orderBy: { id: 'asc' }, select: { id: true, answer_text: true, is_correct: true } },
      },
    });
    const snapshot = questionContent(question);
    const selectedOptions = options.filter((id): id is bigint => id !== null);
    if (snapshot.type !== 'multiple' && selectedOptions.length !== 1) return false;
    const correct = gradeOptions(snapshot.options, selectedOptions.map(String));
    if (correct === null) return false;

    const attempt = await recordAttempt(tx, {
      sessionId, learnerId: session.learner_id, questionId, optionId,
      correct, snapshot, selectedOptions,
      confidence: studyConfidence(form.get('confidence')),
      responseMs: validResponseTime(form.get('shownAt')),
      retry: isRetry,
    });
    if (!revisionQueue(session.question_ids, [...session.attempts, attempt]).next) {
      await tx.study_sessions.update({
        where: { id: sessionId },
        data: { finished_at: new Date() },
      });
    }
    return attempt.id;
  });

  if (result === null) notFound();
  redirect(result ? `/study/${sessionId}?attempt=${result}` : `/study/${sessionId}`);
}

export async function saveQuestionPersonal(form: FormData) {
  const session = parseId(form.get('session'));
  const question = parseId(form.get('question'));
  const email = await learnerEmail();
  if (!session || !question || !email) notFound();
  const db = database();
  const owned = await db.study_sessions.findFirst({
    where: { id: session, mode: { in: ['study', 'revision'] }, learners: { email }, question_ids: { has: question } },
    select: { learner_id: true },
  });
  if (!owned) notFound();
  const note = form.get('note');
  const bookmark = form.get('bookmark');
  if (typeof note === 'string' && Array.from(note).length <= 2000) {
    await db.$executeRaw`
      INSERT INTO question_personal (learner_id, question_id, note) VALUES (${owned.learner_id}, ${question}, ${note.trim()})
      ON CONFLICT (learner_id, question_id) DO UPDATE SET note = excluded.note
    `;
  } else if (bookmark === 'yes' || bookmark === 'no') {
    await db.$executeRaw`
      INSERT INTO question_personal (learner_id, question_id, bookmarked) VALUES (${owned.learner_id}, ${question}, ${bookmark === 'yes'})
      ON CONFLICT (learner_id, question_id) DO UPDATE SET bookmarked = excluded.bookmarked
    `;
  }
  redirect('/study/' + session + (parseId(form.get('attempt')) ? '?attempt=' + parseId(form.get('attempt')) : form.get('review') === 'yes' ? '?review=' + question : ''));
}

export async function saveRevisionPreferences(form: FormData) {
  const limit = Number(form.get('limit'));
  if (!revisionLimits.includes(limit)) redirect('/study/revision');
  const aircraft = await selectedAircraft();
  const learner = await studyLearner();
  await database().$executeRaw`
    INSERT INTO revision_preferences (learner_id, aircraft_id, question_limit, include_new)
    VALUES (${learner.id}, ${aircraft.id}, ${limit}, ${form.get('includeNew') === 'yes'})
    ON CONFLICT (learner_id, aircraft_id) DO UPDATE
    SET question_limit = excluded.question_limit, include_new = excluded.include_new
  `;
  redirect('/study/revision');
}
