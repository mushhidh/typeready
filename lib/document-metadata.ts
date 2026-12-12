import { getDocumentProxy } from 'unpdf';

const monthNames = ['january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december'];
const monthNumber = (label: string) => monthNames.findIndex(month =>
  month === label.toLowerCase() || month.slice(0, 3) === label.toLowerCase()) + 1;

function dateFromText(text: string) {
  const labelled = /\b(?:effective\s+date|date\s+of\s+effect|effective\s+(?:on|from|as\s+of)|effective(?=\s*:))\s*[:–-]?\s*/gi;
  for (const label of text.matchAll(labelled)) {
    const rest = text.slice(label.index + label[0].length);
    const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})\b/.exec(rest);
    const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?[\s-]+([a-z]{3,9})[\s,-]+(\d{4})\b/i.exec(rest);
    const monthFirst = /^([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{4})\b/i.exec(rest);
    const numeric = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})\b/.exec(rest);
    let y: number, m: number, d: number;
    if (iso) [y, m, d] = iso.slice(1).map(Number);
    else if (dayFirst) [y, m, d] = [Number(dayFirst[3]), monthNumber(dayFirst[2]), Number(dayFirst[1])];
    else if (monthFirst) [y, m, d] = [Number(monthFirst[3]), monthNumber(monthFirst[1]), Number(monthFirst[2])];
    else if (numeric && Number(numeric[1]) > 12) [y, m, d] = [Number(numeric[3]), Number(numeric[2]), Number(numeric[1])];
    else if (numeric && Number(numeric[2]) > 12) [y, m, d] = [Number(numeric[3]), Number(numeric[1]), Number(numeric[2])];
    else continue;
    if (y < 1000 || !m || !d) continue;
    const date = new Date(Date.UTC(y, m - 1, d));
    if (date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d) return date;
  }
  return null;
}

function revisionFromText(text: string) {
  return /\brev(?:ision)?\.?\s*(?:(?:no\.?|number)\s*)?[:#\s_-]*([a-z]?\d{1,8}(?:[.\-][a-z0-9]{1,8})*|[a-z])(?=$|[^a-z0-9])/i.exec(text)?.[1] ?? null;
}

export async function detectDocumentMetadata(bytes: Uint8Array, filename: string, metadata: string[]) {
  const text = [...metadata];
  let pdf: Awaited<ReturnType<typeof getDocumentProxy>> | undefined;
  try {
    pdf = await getDocumentProxy(new Uint8Array(bytes));
    for (let index = 1; index <= Math.min(pdf.numPages, 8); index++) {
      const page = await pdf.getPage(index);
      const content = await page.getTextContent();
      text.push(content.items.flatMap(item => 'str' in item ? [item.str] : []).join(' '));
      page.cleanup();
      if (text.some(value => revisionFromText(value)) && text.some(value => dateFromText(value))) break;
    }
  } catch {
    // A readable PDF can still have no extractable text.
  } finally {
    await pdf?.loadingTask.destroy().catch(() => {});
  }
  return {
    revision: text.map(revisionFromText).find(Boolean) ?? revisionFromText(filename.replace(/\.pdf$/i, '').replace(/_/g, ' ')) ?? 'Unknown',
    effective: text.map(dateFromText).find(Boolean) ?? null,
  };
}
