import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import { formId, publishedCards } from '../../../lib/study-tools';
import { visibleQuestionDocuments } from '../../../lib/technical-documents';
import ReferenceLinks from '../../reference-links';
import { atrCode } from '../../../lib/atr';
import ElectricalDiagram from './electrical-diagram';
import { ArrowRight, BookOpen, Circle, Droplets, Fan, Flame, Fuel, Gauge, Plane, Search, SlidersHorizontal, Snowflake, Wind, Zap } from 'lucide-react';
import { bySubtopic, bySystem, questionProgress } from '../../../lib/learning-progress';
import { learnerEmail } from '../../../lib/study-learner';
import { masteryTone } from '../../../lib/study-experience';
import { studyPriority, studyRecommendations } from '../../../lib/study-priority';
import { startAllSystems, startSmartRevision } from '../actions';
import { activeAllSystems } from '../../../lib/all-systems-study';
import { database } from '../../../lib/database';
import StudyProgressCard from '../study-progress-card';
import type { CSSProperties } from 'react';

function systemIcon(name: string) {
  if (/electric/i.test(name)) return Zap;
  if (/conditioning|pressuriz|pneumatic|ventilation/i.test(name)) return Wind;
  if (/engine|propeller|power plant/i.test(name)) return Fan;
  if (/fuel/i.test(name)) return Fuel;
  if (/hydraulic/i.test(name)) return Droplets;
  if (/flight control/i.test(name)) return SlidersHorizontal;
  if (/ice|rain/i.test(name)) return Snowflake;
  if (/landing gear|brak/i.test(name)) return Circle;
  if (/fire/i.test(name)) return Flame;
  if (/instrument|avionic|navigation/i.test(name)) return Gauge;
  return /general/i.test(name) ? Plane : BookOpen;
}

export default async function Systems({ searchParams }: { searchParams: Promise<{ system?: string; q?: string }> }) {
  const [aircraft, query] = await Promise.all([selectedAircraft(), searchParams]);
  const system = formId(query.system);
  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  const email = await learnerEmail();
  const [questions, ongoing] = await Promise.all([
    questionProgress(email, aircraft.id),
    !system && email ? database().study_sessions.findFirst({
      where: { ...activeAllSystems(aircraft.id), learners: { email } },
      select: { id: true, question_ids: true, _count: { select: { attempts: { where: { is_retry: false } } } } },
      orderBy: { id: 'desc' },
    }) : null,
  ]);
  const correct = questions.filter(question => question.firstCorrect === true).length;
  const incorrect = questions.filter(question => question.firstCorrect === false).length;
  const progress = bySystem(questions);
  const systemQuestions = questions.filter((entry) => entry.subjectId === system);
  const topics = bySubtopic(systemQuestions);
  const recommendations = studyRecommendations(systemQuestions)[0];
  const weakTopic = topics.map((topic) => ({ topic, score: Math.max(0, ...systemQuestions
    .filter((item) => item.subtopicId === topic.id).map(studyPriority)) })).sort((a,b) => b.score - a.score)[0];
  const selected = progress.find(({ id }) => id === system);
  const cards = system ? await publishedCards(aircraft.id, system) : [];
  const electrical = selected && /electrical/i.test(selected.name);
  const concepts = new Map<bigint, (typeof cards)[number][]>();
  for (const card of cards) {
    if (card.subject_id !== system || card.concept_id === null) continue;
    const group = concepts.get(card.concept_id) ?? [];
    group.push(card);
    concepts.set(card.concept_id, group);
  }
  const examples = [...concepts.values()].map((group) => group.find((card) => card.questions.explanation) ?? group[0]);
  const refs = await visibleQuestionDocuments(examples.map((card) => card.question_id), aircraft.id);
  return (
    <main className="shell bank experience-screen">
      <h1>{selected?.name ?? 'Aircraft Systems'}</h1>
      {system ? <nav className="study-links"><Link href="/study/systems">All systems</Link>
        {selected && <Link className="button" href={'/study?system=' + system}>Study this system</Link>}
        <Link href="/study/systems/cockpit-tour">Cockpit tour</Link>
      </nav> : <>
        <Link className="aircraft-switch" href="/study/aircraft"><Plane size={20} aria-hidden="true" />{aircraft.name}<span aria-hidden="true">⌄</span></Link>
        <div className="regulations-dashboard systems-dashboard">
          <StudyProgressCard total={questions.length} correct={correct} incorrect={incorrect} details="/study/progress" />
          {(questions.length > 0 || ongoing) && <form action={startAllSystems} className="panel regulations-study-all">
            <h2>Study All Systems</h2>
            <p>{ongoing ? `${ongoing._count.attempts} of ${ongoing.question_ids.length} questions answered`
              : `Practice all ${questions.length} published questions in random order.`}</p>
            {ongoing ? <Link className="button" href={'/study/' + ongoing.id}>Resume Study <ArrowRight size={18} aria-hidden="true" /></Link>
              : <button className="button">Start Studying <ArrowRight size={18} aria-hidden="true" /></button>}
          </form>}
        </div>
        <form className="system-search" role="search">
          <input name="q" type="search" placeholder="Search systems" aria-label="Search aircraft systems" defaultValue={search} />
          <button className="icon-button" aria-label="Search"><Search size={21} aria-hidden="true" /></button>
        </form>
        <nav className="study-links"><Link href="/study">Study options and recent sessions</Link><Link href="/study/systems/cockpit-tour">Cockpit tour</Link></nav>
        <ul className="system-rows">
          {progress.filter((entry) => entry.name.toLowerCase().includes(search.toLowerCase())).map((entry) => {
            const Icon = systemIcon(entry.name);
            const percent = Math.round(entry.mastery / entry.total * 100);
            return <li key={String(entry.id)}>
              <Link href={'/study/systems?system=' + entry.id} className="system-row" data-tone={entry.attempted ? masteryTone(percent) : 'neutral'}>
                <span className="system-icon"><Icon size={23} aria-hidden="true" /></span>
                <span className="system-label">
                  <strong>{entry.name}</strong><small>{entry.total} {entry.total === 1 ? 'question' : 'questions'}</small>
                  <span className="mastery-track" aria-hidden="true"><i style={{ width: percent + '%' }} /></span>
                </span>
                <span className="mastery-ring" style={{ '--percent': percent + '%' } as CSSProperties} aria-label={percent + '% mastery'}><span>{percent}%</span></span>
              </Link>
            </li>;
          })}
        </ul>
        {!progress.some((entry) => entry.name.toLowerCase().includes(search.toLowerCase())) && <p>No systems match this selection.</p>}
      </>}
      {selected && <section className="experience-card system-knowledge">
        <div className="system-knowledge-title"><div><h2>System mastery</h2><p>{selected.attempted} of {selected.total} questions attempted</p></div>
          <strong>{Math.round(selected.mastery / selected.total * 100)}%</strong></div>
        {topics.length > 0 && <ul className="mastery-list">{topics.map((topic) => {
          const score = Math.round(topic.mastery / topic.total * 100);
          return <li key={String(topic.id)} data-tone={topic.attempted ? masteryTone(score) : 'neutral'}>
            <Link href={'/study?focus=subtopic:' + topic.id}>{topic.name}</Link><strong>{score}%</strong>
            <span className="mastery-track" aria-hidden="true"><i style={{ width: score + '%' }} /></span>
            <small>{topic.total} questions</small>
            <details><summary>Concepts and question profiles</summary><ul className="missed-list">{[...topic.concepts.values()].map((concept) => <li key={String(concept.id)}>
              <Link href={'/study?focus=concept:' + concept.id}>{concept.name}</Link> · {Math.round(concept.mastery / concept.total * 100)}%
            </li>)}</ul><Link href={'/study/revision/profile?system=' + selected.id}>View individual question profiles</Link></details>
          </li>;
        })}</ul>}
        {weakTopic && weakTopic.score >= 34 && <p><strong>Learning insight</strong><br />Focus on {weakTopic.topic.name} first.</p>}
        {recommendations && <form className="adaptive-recommendation" action={startSmartRevision}>
          <input type="hidden" name="subject" value={String(selected.id)} /><input type="hidden" name="recommended" value="yes" />
          <button className="button">Review {recommendations.entries.length} recommended questions</button>
        </form>}
      </section>}
      {aircraft.code === atrCode && electrical && <ElectricalDiagram aircraftId={aircraft.id} />}
      {system && <section className="panel">
        <h2>{selected ? 'System concepts' : 'System unavailable'}</h2>
        {examples.length > 0 ? <>
          <p>Open a concept to see a practice question, its answer, and any source available to you.</p>
          <div className="concept-map">{examples.map((example) => (
            <details key={String(example.concept_id)}>
              <summary>{example.knowledge_concepts?.name}</summary>
              <p>{example.questions.prompt}</p>
              <p><strong>{example.questions.answer_options.map((option) => option.answer_text).join(' / ')}</strong></p>
              {example.questions.explanation && <p>{example.questions.explanation}</p>}
              <ReferenceLinks original={example.questions.source_reference} links={refs.filter((ref) => ref.question_id === example.question_id)} />
              <Link href={'/study/flashcards?concept=' + example.concept_id}>Practice this concept</Link>
            </details>
          ))}</div>
        </> : <p>There are no classified concepts for this system yet.</p>}
      </section>}
    </main>
  );
}
