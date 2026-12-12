import Link from 'next/link';
import { notFound } from 'next/navigation';
import { appPath } from '../../../lib/app-path';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { selectedAircraft } from '../../../lib/aircraft';
import ImportForm from './form';

export default async function ImportQuestions({ searchParams }: { searchParams: Promise<{ bank?: string }> }) {
  if (!(await isLocalEditor())) notFound();
  const regulations = (await searchParams).bank === 'regulations';
  const aircraft = regulations ? null : await selectedAircraft();
  const systems = aircraft ? await database().subjects.findMany({ where: { aircraft_id: aircraft.id }, select: { name: true }, orderBy: { name: 'asc' } }) : [];
  return (
    <main className="shell bank experience-screen">
      <Link href={regulations ? '/questions/regulations' : '/questions'}>Back to Question Bank</Link>
      {aircraft && <p className="eyebrow">{aircraft.name}</p>}
      <h1>{regulations ? 'Import Rules & Regulations' : 'Import Aircraft Systems Questions'}</h1>
      <p>Preview a CSV, Excel workbook, Prepware text file, or text-based PDF before saving drafts. For Excel, the first worksheet is used.</p>
      <nav className="study-links"><a href={appPath('/questions/export?template=1' + (regulations ? '&bank=regulations' : ''))}>Download CSV template</a>
        {!regulations && <Link href="/admin/question-studio">AI Question Studio</Link>}</nav>
      <p>Enter the Document Library file’s name in <strong>PDF filename</strong>. In <strong>PDF page</strong>, enter a page or a selection such as <strong>14–16, 19</strong>. If several revisions share the filename, enter <strong>Source revision</strong> too.</p>
      <ImportForm systems={systems.map(({ name }) => name)} bank={regulations ? 'regulations' : 'aircraft'} />
      <p className="muted">Numbered PDFs need lettered choices and an inline answer key for each question. Add image attachments in the question editor.</p>
    </main>
  );
}
