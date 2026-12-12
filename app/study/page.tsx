import StudyOptions from './study-options';

type StudySearch = { system?: string; focus?: string; notice?: string };

export default async function Study({ searchParams }: { searchParams: Promise<StudySearch> }) {
  return <StudyOptions searchParams={searchParams} />;
}
