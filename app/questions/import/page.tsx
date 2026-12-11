import Link from 'next/link';
import { notFound } from 'next/navigation';
import { appPath } from '../../../lib/app-path';
import { database } from '../../../lib/database';
import { isLocalEditor } from '../../../lib/local-access';
import { selectedAircraft } from '../../../lib/aircraft';
import ImportForm from './form';

export default async function ImportQuestions() {
  if (!(await isLocalEditor())) notFound();
  const aircraft = await selectedAircraft();
  const systems = await database().subjects.findMany({ where: { aircraft_id: aircraft.id }, select: { name: true }, orderBy: { name: 'asc' } });
  return (
    <main className="shell bank experience-screen">
      <Link href="/questions">Back to Question Bank</Link>
      <p className="eyebrow">{aircraft.name}</p>
      <h1>Import questions</h1>
      <p>Preview a CSV, Excel workbook, Prepware text file, or text-based PDF before saving drafts. For Excel, the first worksheet is used.</p>
      <nav className="study-links"><a href={appPath('/questions/export?template=1')}>Download CSV template</a><Link href="/admin/question-studio">AI Question Studio</Link></nav>
      <p>Enter the Document Library file’s name in <strong>PDF filename</strong> and its page number in <strong>PDF page</strong>. If several revisions share the same filename, enter <strong>Source revision</strong> too.</p>
      <ImportForm systems={systems.map(({ name }) => name)} />
      <p className="muted">Numbered PDFs need lettered choices and an inline answer key for each question. Add image attachments in the question editor.</p>
    </main>
  );
}
