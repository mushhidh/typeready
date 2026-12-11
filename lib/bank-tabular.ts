import { parse } from 'csv-parse/sync';
import { readSheet } from 'read-excel-file/node';
import { getDocumentProxy } from 'unpdf';
import { parseBank } from './prepware-format.mjs';
import { validOptions } from './question-bank';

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
  qid: string; variants: string[]; system: string; subtopic: string; concept: string; type: string;
  prompt: string; options: { text: string; correct: boolean }[]; explanation: string; reference: string;
  difficulty: number | null; importance: number;
  pdfPage?: number; pdfFilename?: string; sourceRevision?: string;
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
    return rows.filter((row) => row.some((value) => value !== null && value !== '')).map((row, index): ImportQuestion => {
      const get = (key: string) => String(row[headers.indexOf(key)] ?? '').trim();
      const qid = get('question id');
      const type = get('question type').toLowerCase().replace(/\s*\/\s*/g, '_').replace(/[- ]/g, '_') || 'single';
      const keys = get('correct answer').toUpperCase().split(/[\s,;|]+/).filter(Boolean);
      const options = 'ABCDEFGH'.split('').map((letter) => ({ text: get('option ' + letter.toLowerCase()), correct: keys.includes(letter) }));
      if (type === 'true_false') {
        options[0].text ||= 'True';
        options[1].text ||= 'False';
      }
      if (get('image') || type === 'image') throw Error('Row ' + (index + 2) + ': create image-based questions in the editor so the image can be attached.');
      if (keys.some((key) => !/^[A-H]$/.test(key) || !options[key.charCodeAt(0) - 65].text)) {
        throw Error('Row ' + (index + 2) + ': correct answer must identify a populated option.');
      }
      const source = get('source');
      const revision = get('source revision');
      const rawPage = get('pdf page');
      const pdfFilename = get('pdf filename') || (/\.pdf$/i.test(source) ? source : '');
      if (rawPage && !/^[1-9]\d{0,8}$/.test(rawPage)) throw Error('Row ' + (index + 2) + ': PDF page must be a positive whole number.');
      const rawDifficulty = get('difficulty').toLowerCase();
      const rawImportance = get('importance').toLowerCase();
      return {
        qid, variants: get('aircraft types').split(/[;|]/).map((value) => value.trim()).filter(Boolean),
        system: get('system'), subtopic: get('subtopic'), concept: get('concept'), type,
        prompt: get('question'), options: options.filter(({ text }) => text), explanation: get('explanation'),
        pdfPage: rawPage ? Number(rawPage) : undefined, pdfFilename, sourceRevision: revision,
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
          qid: 'PDF-' + first[1], variants: [fallbackVariant], type: key.length > 1 ? 'multiple' : 'single',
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
    qid: question.qid, variants: [fallbackVariant], system: question.system, subtopic: '', concept: '', type: 'single',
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
  if (!questions.length || questions.length > 500) throw Error('Import between 1 and 500 questions per file.');
  for (const [index, item] of questions.entries()) {
    const normalized = item.prompt.toLowerCase().replace(/\s+/g, ' ');
    if (!item.qid || item.qid.length > 100 || !normalized || item.prompt.length > 2000 || !item.system || item.system.length > 120
        || item.reference.length > 2000 || item.explanation.length > 6000 || !validOptions(item.type, item.options)) {
      throw Error('Record ' + (index + 1) + ' (' + (item.qid || 'missing ID') + '): check the question, system and answer key.');
    }
  }
  const entries = [...questions.entries()];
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
  return { questions: questions.filter((_, index) => kept.has(index)), duplicates };
}
