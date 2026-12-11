import Link from 'next/link';
import { notFound } from 'next/navigation';
import { selectedAircraft } from '../../../lib/aircraft';
import { parseId } from '../../../lib/atr';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import DeleteEntry from './delete-entry';
import { signedInLearner } from '../../../lib/study-learner';
import { saveTaxonomy } from './actions';

const notices: Record<string, string> = {
  invalid: 'Choose a system or subtopic and enter a valid name.',
  saved: 'Taxonomy updated.',
  deleted: 'Taxonomy entry deleted.',
  missing: 'That taxonomy entry is no longer available.' ,
  duplicate: 'That name is already used under this parent.',
};

export default async function Taxonomy({ searchParams }: { searchParams: Promise<{ system?: string; notice?: string }> }) {
  if (!(await isLocalEditor())) notFound();
  const { system, notice } = await searchParams;
  const [aircraft, learner] = await Promise.all([selectedAircraft(), signedInLearner()]);
  const requested = parseId(system);
  const db = database();
  const systems = await db.subjects.findMany({
    where: { aircraft_id: aircraft.id }, select: { id: true, name: true }, orderBy: { name: 'asc' },
  });
  const current = systems.find(({ id }) => id === requested) ?? systems[0];
  const subtopics = current ? await db.subject_subtopics.findMany({
    where: { subject_id: current.id },
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { question_applicability: true } },
      knowledge_concepts: { orderBy: { name: 'asc' }, include: { _count: { select: { question_applicability: true } } } },
    },
  }) : [];

  return (
    <main className="shell bank">
      <nav className="study-links" aria-label="Aircraft administration">
        <Link href="/admin/aircraft">Aircraft management</Link>
        <Link href="/questions">Question bank</Link>
      </nav>
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Subtopics and concepts</h1>
      {notice && Object.hasOwn(notices, notice) && <p className="panel" role="status">{notices[notice]}</p>}
      {current ? (
        <>
          <form className="filters">
            <label>Aircraft system<select name="system" defaultValue={String(current.id)}>
              {systems.map(({ id, name }) => <option key={String(id)} value={String(id)}>{name}</option>)}
            </select></label>
            <button className="button">View system</button>
          </form>
          <p><Link href={`/questions?system=${current.id}`}>Open {current.name} question bank</Link></p>
          <TaxonomyForm kind="subtopic" subject={current.id} parent={current.id} />
          <ul className="question-list">
            {subtopics.map((subtopic) => (
              <li className="panel" key={String(subtopic.id)}>
                <h2>{subtopic.name}</h2>
                <p>{subtopic._count.question_applicability} tagged questions</p>
                <details>
                  <summary>Rename subtopic</summary>
                  <TaxonomyForm kind="subtopic" subject={current.id} parent={current.id} entry={subtopic} />
                  {learner?.is_admin && <div className="study-next"><DeleteEntry kind="subtopic" subject={String(current.id)} entry={String(subtopic.id)} name={subtopic.name} /></div>}
                </details>
                {subtopic.knowledge_concepts.length > 0 && (
                  <ul className="question-list">
                    {subtopic.knowledge_concepts.map((concept) => (
                      <li key={String(concept.id)}>
                        <details>
                          <summary>{concept.name} · {concept._count.question_applicability} questions</summary>
                          <TaxonomyForm kind="concept" subject={current.id} parent={subtopic.id} entry={concept} />
                          {learner?.is_admin && <div className="study-next"><DeleteEntry kind="concept" subject={String(current.id)} entry={String(concept.id)} name={concept.name} /></div>}
                        </details>
                      </li>
                    ))}
                  </ul>
                )}
                <TaxonomyForm kind="concept" subject={current.id} parent={subtopic.id} />
              </li>
            ))}
          </ul>
        </>
      ) : <p>Add an aircraft system in <Link href="/admin/aircraft">Aircraft management</Link> first.</p>}
    </main>
  );
}

function TaxonomyForm({ kind, subject, parent, entry }: {
  kind: 'subtopic' | 'concept'; subject: bigint; parent: bigint; entry?: { id: bigint; name: string };
}) {
  return (
    <form className="field-stack study-next" action={saveTaxonomy}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="subject" value={String(subject)} />
      <input type="hidden" name="parent" value={String(parent)} />
      {entry && <input type="hidden" name="entry" value={String(entry.id)} />}
      <label>{kind === 'subtopic' ? 'Subtopic name' : 'Concept name'}<input name="name" defaultValue={entry?.name} required maxLength={100} /></label>
      <button className={entry ? 'button secondary-button' : 'button'}>{entry ? `Save ${kind} name` : `Add ${kind}`}</button>
    </form>
  );
}
