import { readFile } from 'node:fs/promises';
import pg from 'pg';
import { parseBank } from '../lib/prepware-format.mjs';
import { databaseUrl } from '../config/postgres.ts';

const source = 'ATR 72-600 Prepware (FCOM Revision 79.0)';
async function importBank(questions) {
  const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    await client.query('BEGIN');
    const { rows: [aircraft] } = await client.query('SELECT id FROM aircraft_types WHERE code = $1', ['ATR72-600']);
    if (!aircraft) throw new Error('The ATR 72-600 aircraft record is missing.');
    let added = 0;

    for (const question of questions) {
      await client.query(
        'INSERT INTO subjects (aircraft_id, name) VALUES ($1, $2) ON CONFLICT (aircraft_id, name) DO NOTHING',
        [aircraft.id, question.system],
      );
      const { rows: [saved] } = await client.query(
        `INSERT INTO questions (subject_id, prompt, explanation, source_reference, source_bank, source_qid, source_trusted)
         SELECT id, $1, $2, $3, $4, $5, true FROM subjects WHERE aircraft_id = $6 AND name = $7
         ON CONFLICT (regulations, source_bank, source_qid) DO NOTHING
         RETURNING id`,
        [question.prompt, question.explanation, question.reference, source, question.qid, aircraft.id, question.system],
      );
      if (!saved) continue;

      for (const [index, option] of question.options.entries()) {
        await client.query(
          'INSERT INTO answer_options (question_id, answer_text, is_correct) VALUES ($1, $2, $3)',
          [saved.id, option, index === question.correct],
        );
      }
      added++;
    }
    await client.query('COMMIT');
    console.log(`Imported ${added} questions. Preserved ${questions.length - added} previously imported records.`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

const [path, mode] = process.argv.slice(2);
if (!path || (mode && mode !== '--apply')) {
  throw new Error('Usage: node scripts/import-prepware.mjs <review.txt> [--apply]');
}

const text = (await readFile(path, 'utf8')).replaceAll('\r\n', '\n');
const questions = parseBank(text);
if (questions.length !== 180) throw new Error('Expected the original 180 questions.');
console.log(`Validated ${questions.length} unique QIDs across ${new Set(questions.map(({ system }) => system)).size} systems.`);
if (mode === '--apply') await importBank(questions);
