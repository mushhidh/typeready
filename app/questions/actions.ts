'use server';

import { notFound, redirect } from 'next/navigation';
import { atrCode, parseId, prepwareSource } from '../../lib/atr';
import { questionContent } from '../../lib/question-content';
import { bulkDraftWhere, validOptions } from '../../lib/question-bank';
import { database } from '../../lib/database';
import { importDeletionFingerprint, importedQuestions, removeImportedQuestionRecords } from '../../lib/imported-questions';
import { signedInLearner } from '../../lib/study-learner';
import { isLocalEditor } from '../../lib/local-access';

export async function publishPrepware(form: FormData) {
  if (!(await isLocalEditor()) || form.get('confirm') !== 'yes') return;

  await database().questions.updateMany({
    where: {
      status: 'draft',
      source_bank: prepwareSource,
      source_trusted: true,
      subjects: { aircraft_types: { code: atrCode } },
    },
    data: { status: 'published' },
  });
  redirect('/study');
}

export async function deleteImportedQuestions(form: FormData) {
  if (!(await signedInLearner())?.is_admin) notFound();
  const fingerprint = form.get('fingerprint');
  const regulations = form.get('bank') === 'regulations';
  const path = regulations ? '/questions/regulations' : '/questions';
  if (typeof fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(fingerprint)) notFound();
  const result = await database().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('typeready-bank-import'))::text`;
    const rows = await tx.questions.findMany({ where: { ...importedQuestions, regulations }, select: { id: true }, orderBy: { id: 'asc' } });
    const ids = rows.map(({ id }) => id);
    if (importDeletionFingerprint(ids) !== fingerprint) return null;
    return removeImportedQuestionRecords(tx, ids);
  }, { isolationLevel: 'Serializable', timeout: 30000 });
  redirect(path + (result === null ? '?notice=imports-changed' : '?removed=' + result));
}

export async function bulkPublishDrafts(form: FormData) {
  if (!(await signedInLearner())?.is_admin || form.get('verified') !== 'yes') notFound();
  const regulations = form.get('aircraft') === 'regulations';
  const aircraft = parseId(form.get('aircraft'));
  const count = Number(form.get('count'));
  if ((!regulations && aircraft === null) || !Number.isSafeInteger(count) || count < 1) notFound();
  const path = regulations ? '/questions/regulations?bank=regulations' : '/questions?aircraft=' + aircraft;
  const result = await database().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtext('typeready-bank-import'))::text`;
    const where = bulkDraftWhere(aircraft);
    const drafts = await tx.questions.findMany({
      where, orderBy: { id: 'asc' }, include: { answer_options: { orderBy: { id: 'asc' } } },
    });
    if (drafts.length !== count) return null;
    const images = drafts.filter((draft) => draft.question_type === 'image').map(({ id }) => id);
    const available = new Set(images.length ? (await tx.$queryRaw<{ question_id: bigint }[]>`
      SELECT question_id FROM question_images WHERE question_id = ANY(${images}::bigint[])
    `).map(({ question_id }) => question_id) : []);
    const eligible = drafts.flatMap((draft) => {
      const content = questionContent(draft);
      return validOptions(draft.question_type, content.options) && (draft.question_type !== 'image' || available.has(draft.id))
        ? [{ id: draft.id, content }] : [];
    });
    if (!eligible.length) return { published: 0, skipped: drafts.length };
    const published = await tx.questions.updateMany({
      where: { ...where, id: { in: eligible.map(({ id }) => id) } },
      data: { status: 'published', content_version: { increment: 1 } },
    });
    if (published.count !== eligible.length) throw new Error('Drafts changed during publication.');
    await tx.question_versions.createMany({ data: eligible.map(({ id, content }) => ({
      question_id: id, status: 'published', content, published_at: new Date(),
    })) });
    return { published: published.count, skipped: drafts.length - published.count };
  }, { isolationLevel: 'Serializable', timeout: 30000 });
  redirect(result === null ? path + '&notice=drafts-changed' : path + '&' + new URLSearchParams({
    published: String(result.published), skipped: String(result.skipped),
  }));
}
