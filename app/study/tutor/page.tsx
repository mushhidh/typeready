import Link from 'next/link';
import { selectedAircraft } from '../../../lib/aircraft';
import { signedInLearner } from '../../../lib/study-learner';
import { formId, publishedCards } from '../../../lib/study-tools';
import { studyAiEnabled } from '../../../lib/study-ai';
import { visibleQuestionDocuments } from '../../../lib/technical-documents';
import ReferenceLinks from '../../reference-links';
import TutorForm from './tutor-form';

export default async function Tutor({ searchParams }: { searchParams: Promise<{ question?: string }> }) {
  const [aircraft, learner, query] = await Promise.all([selectedAircraft(), signedInLearner(), searchParams]);
  const id = formId(query.question);
  const card = id ? (await publishedCards(aircraft.id)).find((item) => item.question_id === id) : null;
  const refs = card ? await visibleQuestionDocuments([card.question_id], aircraft.id) : [];
  return (
    <main className="shell bank">
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Aircraft Tutor</h1>
      {card && <section className="panel">
        <h2>{card.questions.prompt}</h2>
        <p>{card.questions.explanation ?? 'This question has no published explanation.'}</p>
        <ReferenceLinks original={card.questions.source_reference} links={refs} />
      </section>}
      {!learner ? <Link href="/study/account">Sign in to ask the tutor</Link>
        : studyAiEnabled() ? <TutorForm source={card ? String(card.question_id) : undefined} />
          : <p className="panel">AI tutoring is unavailable on this server. Published explanations and references remain available in Study Mode.</p>}
    </main>
  );
}
