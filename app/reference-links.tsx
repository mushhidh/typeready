import { appPath } from '../lib/app-path';
import type { VisibleQuestionDocument } from '../lib/technical-documents';

export default function ReferenceLinks({ original, links }: { original?: string | null; links: VisibleQuestionDocument[] }) {
  const matching = links.filter((link) => link.reference_text === (original ?? ''));
  const link = matching.find((item) => item.kind === 'reference') ?? matching[0];
  if (!link) return original ? <p className="study-reference">{original}</p> : null;
  const document = link.technical_document_aircraft.technical_documents;
  return (
    <p className="study-reference">
      <a href={appPath('/study/documents/' + link.document_id + '/file?page=' + link.pdf_page)}
        target="_blank" rel="noopener" title={document.title + ' · Rev ' + document.revision + ' · PDF page ' + link.pdf_page}>
        {original || link.label || document.title}
      </a>
    </p>
  );
}
