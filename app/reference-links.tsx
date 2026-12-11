import { appPath } from '../lib/app-path';
import type { VisibleQuestionDocument } from '../lib/technical-documents';
import ReferencePreview from './reference-preview';

export default function ReferenceLinks({ original, links }: { original?: string | null; links: VisibleQuestionDocument[] }) {
  const matching = links.filter((link) => link.reference_text === (original ?? ''));
  const link = matching.find((item) => item.kind === 'reference') ?? matching[0];
  if (!link) return original ? <p className="study-reference">{original}<small className="reference-unavailable">PDF preview unavailable</small></p> : null;
  const document = link.technical_document_aircraft.technical_documents;
  return (
    <div className="study-reference">
      <ReferencePreview href={appPath('/study/documents/' + link.document_id + '/file?page=' + link.pdf_page)}
        title={document.title + ' · Rev ' + document.revision + ' · PDF page ' + link.pdf_page}
        label={original || link.label || document.title} />
    </div>
  );
}
