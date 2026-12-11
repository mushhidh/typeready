import Link from 'next/link';
import { notFound } from 'next/navigation';
import { parseId } from '../../../lib/atr';
import { selectedAircraft } from '../../../lib/aircraft';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import NewQuestionEditor from './editor';

const notices: Record<string,string> = {
  invalid: 'Check the aircraft and classification, question text, and correct answer choices.',
  duplicate: 'A question with the same text or ID already exists.',
  image: 'Choose a PNG, JPEG, or WebP image no larger than 512 KB.',
};

export default async function NewQuestion({ searchParams }: { searchParams: Promise<{ notice?: string; aircraft?: string }> }) {
  if (!(await isLocalEditor())) notFound();
  const [aircraft, query, variants] = await Promise.all([selectedAircraft(), searchParams, database().aircraft_types.findMany({
    select: { id: true, name: true, subjects: { orderBy: { name: 'asc' }, select: {
      id: true, name: true, subject_subtopics: { orderBy: { name: 'asc' }, select: {
        id: true, name: true, knowledge_concepts: { select: { id: true, name: true }, orderBy: { name: 'asc' } },
      } },
    } } }, orderBy: { name: 'asc' },
  })]);
  return <main className="shell bank experience-screen">
    <Link href="/questions">Back to Question Bank</Link><h1>Create new question</h1>
    {query.notice && Object.hasOwn(notices, query.notice) && <p role="alert">{notices[query.notice]}</p>}
    <NewQuestionEditor selected={String(variants.find((variant) => variant.id === parseId(query.aircraft))?.id ?? aircraft.id)} aircraft={variants.map((variant) => ({
      id: String(variant.id), name: variant.name, systems: variant.subjects.map((system) => ({
        id: String(system.id), name: system.name, topics: system.subject_subtopics.map((topic) => ({
          id: String(topic.id), name: topic.name, concepts: topic.knowledge_concepts.map((concept) => ({
            id: String(concept.id), name: concept.name,
          })),
        })),
      })),
    }))} />
  </main>;
}
