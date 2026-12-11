import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { learnerEmail } from '../../../lib/study-learner';
import { formId, publishedCards } from '../../../lib/study-tools';
import { visibleQuestionDocuments } from '../../../lib/technical-documents';
import ReferenceLinks from '../../reference-links';
import { reviewCard } from './actions';

export default async function Flashcards({ searchParams }: {
  searchParams: Promise<{ system?: string; concept?: string; saved?: string }>;
}) {
  const [aircraft, email, query] = await Promise.all([selectedAircraft(), learnerEmail(), searchParams]);
  const system = formId(query.system);
  const concept = formId(query.concept);
  const saved = query.saved === 'yes';
  const db = database();
  const [cards, reviews] = await Promise.all([
    publishedCards(aircraft.id),
    email ? db.$queryRaw<{ question_id: bigint; due: boolean; bookmarked: boolean }[]>`
      SELECT question_id, confidence IS NULL OR due_at <= clock_timestamp() AS due, bookmarked FROM flashcard_reviews
      JOIN learners ON learners.id = flashcard_reviews.learner_id
      WHERE learners.email = ${email} AND aircraft_id = ${aircraft.id}
    ` : [],
  ]);
  const reviewsById = new Map(reviews.map((review) => [review.question_id, review] as const));
  const systems = new Map(cards.map((card) => [card.subject_id, card.subjects.name]));
  const concepts = new Map(cards.flatMap((card) => card.concept_id && card.knowledge_concepts
    ? [[card.concept_id, card.knowledge_concepts.name] as const] : []));
  const deck = cards.filter((card) => (!system || card.subject_id === system)
    && (!concept || card.concept_id === concept) && (!saved || reviewsById.get(card.question_id)?.bookmarked));
  const due = deck.filter((card) => reviewsById.get(card.question_id)?.due ?? true);
  const card = due[0];
  const refs = card ? await visibleQuestionDocuments([card.question_id], aircraft.id) : [];
  return (
    <main className="shell bank">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Flashcards</h1>
      <form className="panel tools-form">
        <label>System<select name="system" defaultValue={String(system ?? '')}>
          <option value="">All systems</option>
          {[...systems].map(([id, name]) => <option key={String(id)} value={String(id)}>{name}</option>)}
        </select></label>
        <label>Concept<select name="concept" defaultValue={String(concept ?? '')}>
          <option value="">All concepts</option>
          {[...concepts].map(([id, name]) => <option key={String(id)} value={String(id)}>{name}</option>)}
        </select></label>
        <label><input type="checkbox" name="saved" value="yes" defaultChecked={saved} /> Bookmarked only</label>
        <button className="button">Open deck</button>
      </form>
      <p>{due.length} ready · {deck.length - due.length} scheduled</p>
      {card ? (
        <article className="panel" key={String(card.question_id)}>
          <p className="eyebrow">{card.subjects.name}{card.knowledge_concepts && ' · ' + card.knowledge_concepts.name}</p>
          <h2>{card.questions.prompt}</h2>
          <details>
            <summary>Reveal answer</summary>
            <p><strong>{card.questions.answer_options.map((option) => option.answer_text).join(' / ')}</strong></p>
            {card.questions.explanation && <p>{card.questions.explanation}</p>}
            <ReferenceLinks original={card.questions.source_reference} links={refs} />
            <form action={reviewCard} className="study-links">
              <input type="hidden" name="question" value={String(card.question_id)} />
              <input type="hidden" name="system" value={String(system ?? '')} />
              <input type="hidden" name="concept" value={String(concept ?? '')} />
              <input type="hidden" name="saved" value={saved ? 'yes' : ''} />
              <button className="button" name="rating" value="1">Again · 10 min</button>
              <button className="button" name="rating" value="2">Unsure · 1 day</button>
              <button className="button" name="rating" value="3">Confident · 4 days</button>
              <button className="button secondary" name="rating" value={reviewsById.get(card.question_id)?.bookmarked ? 'unbookmark' : 'bookmark'}>
                {reviewsById.get(card.question_id)?.bookmarked ? 'Remove bookmark' : 'Bookmark'}
              </button>
            </form>
          </details>
        </article>
      ) : <p className="panel">{deck.length ? 'This deck is caught up.' : 'There are no cards in this deck.'}</p>}
      <nav className="study-links"><Link href="/study/revision">Smart Revision</Link><Link href="/study/goals">Study goals</Link></nav>
    </main>
  );
}
