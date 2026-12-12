import Link from 'next/link';
import { notFound } from 'next/navigation';
import { parseId } from '../../../../lib/atr';
import { database } from '../../../../lib/database';
import { isLocalEditor } from '../../../../lib/local-access';
import { appPath } from '../../../../lib/app-path';
import QuestionImage from '../../question-image';
import { questionStatuses, questionTypes } from '../../../../lib/question-bank';
import { questionContent, storedContent } from '../../../../lib/question-content';
import { linkQuestionDocument, publishQuestionRevision, removeQuestionDocument, saveApplicability, saveDifficulty, saveQuestionRevision, saveQuestionTaxonomy, submitQuestionReview } from './actions';

const notices: Record<string, string> = {
  saved: 'Revision saved as a draft. Submit it for technical review below.',
  review: 'Submitted for technical review.',
  published: 'Revision published for Study Mode.',
  invalid: 'Enter a question, complete every answer, and select exactly one correct answer.',
  stale: 'A newer revision was published. Start from the current question and save a new draft.',
  applicability: 'Aircraft applicability updated.',
  'original-system': 'The original aircraft and system are required for the source record.',
  tagged: 'Question classification updated.',
  difficulty: 'Study difficulty and revision importance updated.',
  'tag-invalid': 'The aircraft system or classification changed. Choose a valid classification.',
  'document-linked': 'Verified PDF page linked.',
  'document-invalid': 'Choose an applicable revision and a valid PDF page, then confirm that you checked them.',
  'document-removed': 'Document link removed.',
};

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string }> };

export default async function EditQuestion({ params, searchParams }: Props) {
  const id = parseId((await params).id);
  if (id === null || !(await isLocalEditor())) notFound();
  const question = await database().questions.findFirst({
    where: { id },
    include: {
      answer_options: { orderBy: { id: 'asc' } },
      question_versions: { orderBy: [{ created_at: 'desc' }, { id: 'desc' }] },
      subjects: { include: { aircraft_types: { select: { name: true } } } },
      question_applicability: { include: {
        subjects: { include: { aircraft_types: { select: { name: true } } } },
        question_document_links: {
          orderBy: { id: 'asc' },
          include: { technical_document_aircraft: { include: {
            technical_documents: { select: { title: true, revision: true, archived_at: true } },
          } } },
        },
      } },
    },
  });
  if (!question) notFound();
  const [targetSystems, subtopics, manuals] = await Promise.all([
    database().subjects.findMany({
      where: { aircraft_id: { not: question.subjects.aircraft_id } },
      orderBy: [{ aircraft_types: { name: 'asc' } }, { name: 'asc' }],
      include: { aircraft_types: { select: { name: true } } },
    }),
    database().subject_subtopics.findMany({
      where: { subject_id: { in: question.question_applicability.map((entry) => entry.subject_id) } },
      orderBy: { name: 'asc' },
      include: { knowledge_concepts: { orderBy: { name: 'asc' } } },
    }),
    database().technical_document_aircraft.findMany({
      where: {
        aircraft_id: { in: question.question_applicability.map((entry) => entry.aircraft_id) },
        technical_documents: { archived_at: null },
      },
      select: {
        aircraft_id: true, document_id: true,
        technical_documents: { select: { title: true, document_type: true, revision: true, page_count: true } },
      },
      orderBy: [{ technical_documents: { title: 'asc' } }, { document_id: 'desc' }],
    }),
  ]);
  const { notice } = await searchParams;
  const current = questionContent(question);
  const pending = question.question_versions.find(({ status, content }) => status === 'in_review' &&
    content && typeof content === 'object' && 'baseVersion' in content && content.baseVersion === question.content_version);
  const reviewContent = pending ? storedContent(pending.content) : null;
  const previewReference = reviewContent?.reference ?? current.reference;
  const linkedPage = question.question_applicability.flatMap((entry) => entry.question_document_links)
    .find((link) => link.kind === 'reference' && link.reference_text === (previewReference ?? '') &&
      !link.technical_document_aircraft.technical_documents.archived_at);
  return (
    <main className="shell bank">
      <Link href={question.regulations ? '/questions/regulations' : '/questions'}>Back to question bank</Link>
      <p className="eyebrow">{question.subjects.name}{question.source_qid ? ` · QID ${question.source_qid}` : ''}</p>
      <h1>Edit question</h1>
      <p>{questionTypes[question.question_type as keyof typeof questionTypes]} · {questionStatuses[question.status as keyof typeof questionStatuses]}</p>
      <QuestionImage id={id} />
      {(question.status === 'draft' || (pending && reviewContent)) && <section id="publication" className="panel">
        <h2>Publish question</h2>
        {linkedPage && <p className="study-reference"><a target="_blank" rel="noopener"
          href={appPath('/study/documents/' + linkedPage.document_id + '/file?page=' + encodeURIComponent(linkedPage.pdf_pages ?? String(linkedPage.pdf_page)))}>
          Open linked PDF · {linkedPage.pdf_pages ?? linkedPage.pdf_page}
        </a></p>}
        {pending && reviewContent ? <form className="field-stack" action={publishQuestionRevision}>
          <input type="hidden" name="question" value={String(id)} />
          <input type="hidden" name="version" value={String(pending.id)} />
          <p><strong>{reviewContent.prompt}</strong></p>
          <p>Correct answers: {reviewContent.options.filter((option) => option.correct).map((option) => option.text).join(' / ')}</p>
          {reviewContent.reference && <p className="study-reference">{reviewContent.reference}</p>}
          <label className="inline-choice"><input type="checkbox" name="verified" value="yes" required /> I verified the answer and applicable sources.</label>
          <button className="button">Approve and publish</button>
        </form> : <form className="study-links" action={submitQuestionReview}>
          <input type="hidden" name="question" value={String(id)} />
          <button className="button">Submit current draft for review</button>
        </form>}
      </section>}
      <p><Link href={'/questions/analytics/' + id}>Question analytics</Link></p>
      {notice && Object.hasOwn(notices, notice) && <p className="panel" role="status">{notices[notice]}</p>}
      <form className="panel field-stack" action={saveQuestionRevision}>
        <input type="hidden" name="question" value={String(id)} />
        <input type="hidden" name="baseVersion" value={String(question.content_version)} />
        <div>
          <label htmlFor="edit-prompt">Question</label>
          <textarea id="edit-prompt" name="prompt" defaultValue={current.prompt} required maxLength={2000} />
        </div>
        <fieldset className="field-stack">
          <legend>Answer choices</legend>
          {current.options.map((option, index) => (
            <div className="field-stack" key={option.id}>
              <label>Choice {index + 1}<input name={`choice-${option.id}`} readOnly={question.question_type === 'true_false'} defaultValue={option.text} required maxLength={2000} /></label>
              <label className="inline-choice"><input type={question.question_type === 'multiple' ? 'checkbox' : 'radio'} name="correct" value={option.id} defaultChecked={option.correct} required={question.question_type !== 'multiple'} /> Correct choice</label>
            </div>
          ))}
        </fieldset>
        <div>
          <label htmlFor="edit-explanation">Explanation</label>
          <textarea id="edit-explanation" name="explanation" defaultValue={current.explanation ?? ''} maxLength={6000} />
        </div>
        <label>FCOM reference<input name="reference" defaultValue={current.reference ?? ''} maxLength={2000} /></label>
        <label className="inline-choice"><input type="checkbox" name="reassess" value="yes" /> Underlying technical concept changed · require reassessment on publication</label>
        <button className="button">Save draft revision</button>
      </form>
      <form className="panel field-stack study-history" action={saveDifficulty}>
        <input type="hidden" name="question" value={String(id)} />
        <label>Study difficulty<select name="difficulty" defaultValue={question.difficulty ?? ''}>
          <option value="">Unrated</option>
          {[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>Level {level}</option>)}
        </select></label>
        <label>Revision importance<select name="importance" defaultValue={question.revision_importance}>
          {[1, 2, 3, 4, 5].map((level) => <option key={level} value={level}>{level}{level === 3 ? ' · Standard' : ''}</option>)}
        </select></label>
        <button className="button secondary-button">Save study settings</button>
      </form>
      {!question.regulations && <section className="study-history panel">
        <h2>Aircraft applicability</h2>
        <p>Original source system · {question.subjects.aircraft_types.name} · {question.subjects.name}</p>
        {question.question_applicability.filter((entry) => entry.aircraft_id !== question.subjects.aircraft_id).map((entry) => (
          <form action={saveApplicability} className="study-links" key={String(entry.aircraft_id)}>
            <input type="hidden" name="question" value={String(id)} />
            <input type="hidden" name="system" value={String(entry.subject_id)} />
            <span>{entry.subjects.aircraft_types.name} · {entry.subjects.name}</span>
            <button className="button secondary-button" name="intent" value="remove">Remove applicability</button>
          </form>
        ))}
        {targetSystems.length ? (
          <form action={saveApplicability} className="field-stack">
            <input type="hidden" name="question" value={String(id)} />
            <label>Applicable variant and system
              <select name="system" required defaultValue="">
                <option value="" disabled>Choose a variant and system</option>
                {targetSystems.map((system) => <option key={String(system.id)} value={String(system.id)}>{system.aircraft_types.name} · {system.name}</option>)}
              </select>
            </label>
            <button className="button" name="intent" value="assign">Save applicability</button>
          </form>
        ) : <p>Add a system for another variant in <Link href="/admin/aircraft">Aircraft management</Link> to share this question.</p>}
      </section>}
      <section className="study-history panel">
        <h2>Linked manual pages and figures</h2>
        {current.reference && <p className="study-reference">{current.reference}</p>}
        {question.question_applicability.map((entry) => {
          const eligible = manuals.filter((manual) => manual.aircraft_id === entry.aircraft_id);
          const hasCurrent = entry.question_document_links.some((link) =>
            link.reference_text === (current.reference ?? '') && !link.technical_document_aircraft.technical_documents.archived_at);
          return (
            <div className="study-next" key={String(entry.aircraft_id)}>
              <h3>{entry.subjects.aircraft_types.name}</h3>
              {!hasCurrent && <p>No PDF page linked to the current reference.</p>}
              {entry.question_document_links.map((link) => {
                const document = link.technical_document_aircraft.technical_documents;
                return (
                  <form action={removeQuestionDocument} className="study-links" key={String(link.id)}>
                    <input type="hidden" name="question" value={String(id)} />
                    <input type="hidden" name="link" value={String(link.id)} />
                    <a href={appPath('/study/documents/' + link.document_id + '/file?page=' + encodeURIComponent(link.pdf_pages ?? String(link.pdf_page)))} target="_blank" rel="noopener">
                      {link.label || document.title} · Rev {document.revision} · PDF {link.pdf_pages ? 'pages ' + link.pdf_pages : 'page ' + link.pdf_page}
                    </a>
                    {document.archived_at ? <span>Archived revision</span> : link.reference_text !== (current.reference ?? '') && <span>Linked to an earlier reference</span>}
                    <button className="button secondary-button">Remove link</button>
                  </form>
                );
              })}
              {eligible.length > 0 && <details open={!hasCurrent}>
                <summary>{hasCurrent ? 'Add another PDF link' : 'Link a PDF page'}</summary>
                <form action={linkQuestionDocument} className="field-stack">
                  <input type="hidden" name="question" value={String(id)} />
                  <input type="hidden" name="aircraft" value={String(entry.aircraft_id)} />
                  <input type="hidden" name="version" value={question.content_version} />
                  <label>Document revision<select name="document" required>
                    {eligible.map(({ document_id, technical_documents: manual }) =>
                      <option key={String(document_id)} value={String(document_id)}>{manual.document_type} · {manual.title} · Rev {manual.revision} · {manual.page_count} pages</option>)}
                  </select></label>
                  <label>PDF pages<input name="page" placeholder="14–16, 19" maxLength={600} required /></label>
                  <label>Link type<select name="kind"><option value="reference">Manual reference</option><option value="figure">Figure or diagram</option></select></label>
                  <label>Link label (optional)<input name="label" maxLength={120} /></label>
                  <label className="inline-choice"><input type="checkbox" name="verified" value="yes" required /> I checked the revision and PDF page in the reader.</label>
                  <button className="button">Link verified page</button>
                </form>
              </details>}
            </div>
          );
        })}
        <p><Link href="/admin/documents">Manage manual revisions</Link></p>
      </section>
      <section className="study-history panel">
        <h2>Learning classification</h2>
        {question.question_applicability.map((entry) => {
          const topics = subtopics.filter((topic) => topic.subject_id === entry.subject_id);
          const selection = entry.concept_id !== null ? `concept:${entry.concept_id}` :
            entry.subtopic_id !== null ? `subtopic:${entry.subtopic_id}` : '';
          return (
            <form action={saveQuestionTaxonomy} className="field-stack study-next" key={String(entry.aircraft_id)}>
              <input type="hidden" name="question" value={String(id)} />
              <input type="hidden" name="aircraft" value={String(entry.aircraft_id)} />
              <input type="hidden" name="subject" value={String(entry.subject_id)} />
              <label>{entry.subjects.aircraft_types.name} · {entry.subjects.name}
                <select name="focus" defaultValue={selection} key={selection}>
                  <option value="">Unclassified</option>
                  {topics.map((topic) => (
                    <optgroup label={topic.name} key={String(topic.id)}>
                      <option value={`subtopic:${topic.id}`}>{topic.name} (subtopic only)</option>
                      {topic.knowledge_concepts.map((concept) => <option key={String(concept.id)} value={`concept:${concept.id}`}>{concept.name}</option>)}
                    </optgroup>
                  ))}
                </select>
              </label>
              {topics.length > 0 && <button className="button secondary-button">Save classification</button>}
            </form>
          );
        })}
        <p><Link href="/admin/taxonomy">Manage subtopics and concepts</Link></p>
      </section>
      {question.question_versions.length > 0 && (
        <section className="study-history">
          <h2>Revision history</h2>
          <ul className="question-list">
            {question.question_versions.map((version) => {
              const content = storedContent(version.content);
              if (!content) return null;
              return (
                <li className="panel" key={String(version.id)}>
                  <p><strong>{version.status === 'published' ? 'Published version' : version.status === 'in_review' ? 'In technical review' : 'Draft revision'}</strong></p>
                  <details>
                    <summary>{content.prompt}</summary>
                    <ol>{content.options.map((option) => <li key={option.id}>{option.text}{option.correct ? ' (correct)' : ''}</li>)}</ol>
                    <p>{content.explanation}</p><p>{content.reference}</p>
                  </details>
                  {version.status === 'draft' && <form action={submitQuestionReview}>
                    <input type="hidden" name="question" value={String(id)} /><input type="hidden" name="version" value={String(version.id)} />
                    <button className="button secondary-button">Submit revision for review</button>
                  </form>}
                  {version.status === 'in_review' && version.id !== pending?.id && (
                    <form className="study-next field-stack" action={publishQuestionRevision}>
                      <input type="hidden" name="question" value={String(id)} />
                      <input type="hidden" name="version" value={String(version.id)} />
                      <label className="inline-choice"><input type="checkbox" name="verified" value="yes" required /> I verified the answer and applicable sources.</label>
                      <button className="button">Approve and publish</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </main>
  );
}
