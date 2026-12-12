import { parse } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import { getDocumentProxy } from 'unpdf';
import { parseBank } from './prepware-format.mjs';
import { optionIssue } from './question-bank';
import { pdfPages } from './document-format';

export const bankHeaders = ['Question ID', 'Aircraft types', 'System', 'Subtopic', 'Concept', 'Question type',
  'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Option E', 'Option F', 'Option G', 'Option H', 'Correct answer', 'Explanation',
  'Difficulty', 'Importance', 'Source', 'Source revision', 'Reference', 'PDF filename', 'PDF page', 'Image', 'Status'];

export function csvRow(values: unknown[]) {
  return values.map((value) => {
    const text = String(value ?? '');
    const escaped = /^[\s]*[=+\-@\t\r\n]/.test(text) ? "'" + text : text;
    return '"' + escaped.replaceAll('"', '""') + '"';
  }).join(',');
}

const difficulties: Record<string, number> = { easy: 2, medium: 3, hard: 4, expert: 5 };
const importanceLevels: Record<string, number> = { normal: 3, high: 4, critical: 5 };

export type ImportQuestion = {
  authority?: string;
  issue?: string;
  qid: string; variants: string[]; system: string; subtopic: string; concept: string; type: string;
  prompt: string; options: { text: string; correct: boolean }[]; explanation: string; reference: string;
  difficulty: number | null; importance: number;
  pdfPage?: number; pdfPageSpec?: string; pdfFilename?: string; sourceRevision?: string;
};

export async function parseQuestionFile(file: File, fallbackVariant: string, fallbackSystem: string) {
  const extension = file.name.toLowerCase().split('.').at(-1);
  if (extension === 'csv' || extension === 'xlsx') {
    const rows: unknown[][] = extension === 'xlsx' ? await readSheet(Buffer.from(await file.arrayBuffer()))
      : parse(await file.text(), { bom: true, skip_empty_lines: true, relax_column_count: true, max_record_size: 24000 });
    const headers = (rows.shift() ?? []).map((value) => String(value ?? '').trim().toLowerCase());
    if (new Set(headers).size !== headers.length || !['question id', 'system', 'question', 'correct answer'].every((label) => headers.includes(label))) {
      throw Error('Use the template headers, including Question ID, System, Question, and Correct answer.');
    }
    return rows.filter((row) => row.some((value) => value !== null && value !== '')).map((row): ImportQuestion => {
      const get = (key: string) => String(row[headers.indexOf(key)] ?? '').trim();
      const qid = get('question id');
      const type = get('question type').toLowerCase().replace(/\s*\/\s*/g, '_').replace(/[- ]/g, '_') || 'single';
      const keys = get('correct answer').toUpperCase().split(/[\s,;|]+/).filter(Boolean);
      const options = 'ABCDEFGH'.split('').map((letter) => ({ text: get('option ' + letter.toLowerCase()), correct: keys.includes(letter) }));
      if (type === 'true_false') {
        options[0].text ||= 'True';
        options[1].text ||= 'False';
      }
      const hasImage = get('image') || type === 'image';
      const invalidKey = keys.some((key) => !/^[A-H]$/.test(key) || !options[key.charCodeAt(0) - 65].text);
      const source = get('source');
      const revision = get('source revision');
      const rawPage = get('pdf page');
      const pdfFilename = get('pdf filename') || (/\.pdf$/i.test(source) ? source : '');
      const pages = rawPage ? pdfPages(rawPage) : null;
      const invalidPage = rawPage && !pages;
      const rawDifficulty = get('difficulty').toLowerCase();
      const rawImportance = get('importance').toLowerCase();
      return {
        authority: get('jurisdiction or issuing authority'),
        issue: hasImage ? 'Create image-based questions in the editor so the image can be attached.'
          : invalidKey ? 'Correct answer must identify a populated option from A to H.'
          : invalidPage ? 'Use a page number, range or comma-separated list of up to 50 pages.' : undefined,
        qid, variants: get('aircraft types').split(/[;|]/).map((value) => value.trim()).filter(Boolean),
        system: get('system'), subtopic: get('subtopic'), concept: get('concept'), type,
        prompt: get('question'), options: options.filter(({ text }) => text), explanation: get('explanation'),
        pdfPage: pages?.[0], pdfPageSpec: pages && pages.length > 1 ? rawPage : undefined, pdfFilename, sourceRevision: revision,
        reference: [source, revision && 'Rev ' + revision, get('reference')].filter(Boolean).join(' · '),
        difficulty: difficulties[rawDifficulty] ?? (/^[1-5]$/.test(rawDifficulty) ? Number(rawDifficulty) : null),
        importance: importanceLevels[rawImportance] ?? (/^[1-5]$/.test(rawImportance) ? Number(rawImportance) : 3),
      };
    });
  }
  let raw: string;
  if (extension === 'pdf') {
    const document = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    try {
      if (document.numPages > 80) throw Error('Use a question-bank PDF with at most 80 pages.');
      const pages = [];
      for (let index = 1; index <= document.numPages; index++) {
        const page = await document.getPage(index);
        const { items } = await page.getTextContent();
        pages.push(items.map((item) => 'str' in item ? item.str + (item.hasEOL ? '\n' : ' ') : '').join(''));
        page.cleanup();
      }
      raw = pages.join('\n');
      if (!raw.trim()) throw Error('No selectable text was found. Convert scans to text or Excel first.');
    } finally {
      await document.loadingTask.destroy();
    }
    if (!/QID:\s*\d+\s*\|\s*SYSTEM:/i.test(raw)) {
      if (!fallbackSystem) throw Error('Choose a system for a numbered PDF question bank.');
      const sections = raw.split(/(?=^\s*\d+[.)]\s+\S)/m).filter((block) => /^\s*\d+[.)]\s+/m.test(block));
      if (!sections.length) throw Error('No numbered question blocks found in this PDF.');
      return sections.map((block): ImportQuestion => {
        const first = /^\s*(\d+)[.)]\s+(.+)/m.exec(block)!;
        const key = /^\s*(?:Correct answer|Answer)\s*:\s*([A-H](?:[ ,;]+[A-H])*)\s*$/im.exec(block)?.[1].toUpperCase().split(/[ ,;]+/) ?? [];
        const options = [...block.matchAll(/^\s*([A-H])[.)]\s+(.+)$/gm)].map((option) => ({ text: option[2].trim(), correct: key.includes(option[1]) }));
        return {
          qid: 'PDF-' + first[1], variants: fallbackVariant ? [fallbackVariant] : [], type: key.length > 1 ? 'multiple' : 'single',
          prompt: first[2].trim(), options, system: fallbackSystem, subtopic: '', concept: '',
          reference: '', explanation: '', difficulty: null, importance: 3,
        };
      });
    }
  } else if (extension === 'txt') {
    raw = await file.text();
  } else {
    throw Error('Choose a CSV, XLSX, text, or text-based PDF file.');
  }
  return parseBank(raw.replace(/^\s+(?=={5,})/gm, '')).map((question): ImportQuestion => ({
    qid: question.qid, variants: fallbackVariant ? [fallbackVariant] : [], system: question.system, subtopic: '', concept: '', type: 'single',
    prompt: question.prompt, options: question.options.map((text, index) => ({ text, correct: index === question.correct })),
    explanation: question.explanation, reference: question.reference, difficulty: null, importance: 3,
  }));
}

export type DuplicateImportRecord = { kept: number; skipped: number; reason: string; keptQuestion: ImportQuestion; skippedQuestion: ImportQuestion };

export function validateImportRows(questions: ImportQuestion[], policy: 'first' | 'last' | 'review' = 'review') {
  const ids = new Map<string, number>();
  const prompts = new Map<string, number>();
  const duplicates: DuplicateImportRecord[] = [];
  const kept = new Set<number>();
  if (!questions.length) throw Error('No questions found in the file.');
  const issues: string[] = [];
  const entries = [...questions.entries()].filter(([index, item]) => {
    const problems = [
      item.issue,
      (!item.qid || item.qid.length > 100) && 'Question ID must contain 1–100 characters.',
      (!item.prompt.trim() || item.prompt.length > 2000) && 'Question must contain 1–2,000 characters.',
      (!item.system.trim() || item.system.length > 120) && 'System must contain 1–120 characters.',
      item.reference.length > 2000 && 'Reference exceeds 2,000 characters.',
      item.explanation.length > 6000 && 'Explanation exceeds 6,000 characters.',
      optionIssue(item.type, item.options),
    ].filter(Boolean);
    if (!problems.length) return true;
    issues.push('Record ' + (index + 1) + ' (' + (item.qid.slice(0, 100) || 'missing ID') + ') — ' + problems.join(' '));
    return false;
  });
  if (policy === 'last') entries.reverse();
  for (const [index, item] of entries) {
    const key = item.qid.toLowerCase();
    const prompt = item.prompt.toLowerCase().replace(/\s+/g, ' ');
    const byId = ids.get(key);
    const byPrompt = prompts.get(prompt);
    const match = byId ?? byPrompt;
    if (match !== undefined) {
      duplicates.push({ kept: match + 1, skipped: index + 1,
        reason: byId !== undefined ? 'Same Question ID' : 'Same question text',
        keptQuestion: questions[match], skippedQuestion: item });
      continue;
    }
    ids.set(key, index);
    prompts.set(prompt, index);
    kept.add(index);
  }
  return { questions: questions.filter((_, index) => kept.has(index)), duplicates, issues };
}
