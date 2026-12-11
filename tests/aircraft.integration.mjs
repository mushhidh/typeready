import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import pg from 'pg';
import { databaseUrl } from '../config/postgres.ts';

test('a question and its attempt history can be shared by two aircraft', async () => {
  const client = new pg.Client({ connectionString: databaseUrl(), connectionTimeoutMillis: 5000 });
  await client.connect();
  try {
    await client.query('BEGIN');
    const fixture = randomUUID();
    const one = async (sql, args) => (await client.query(sql, args)).rows[0];
    const original = await one("SELECT id, family_id FROM aircraft_types WHERE code = 'ATR72-600'");
    assert.ok(original, 'apply the aircraft applicability migration first');
    const additional = await one(
      'INSERT INTO aircraft_types (code, name, family_id) VALUES ($1,$2,$3) RETURNING id',
      ['TEST-' + fixture, 'Disposable aircraft', original.family_id],
    );
    const addSystem = (aircraft) => one('INSERT INTO subjects (aircraft_id,name) VALUES ($1,$2) RETURNING id', [aircraft, fixture]);
    const systemA = await addSystem(original.id);
    const systemB = await addSystem(additional.id);
    const question = await one(
      "INSERT INTO questions (subject_id, prompt, source_bank, source_qid, source_reference, status) VALUES ($1,$2,$3,'12345','Original reference','published') RETURNING id",
      [systemA.id, 'Disposable test question', fixture],
    );
    const choice = await one(
      "INSERT INTO answer_options (question_id,answer_text,is_correct) VALUES ($1,'Test option',true) RETURNING id",
      [question.id],
    );
    const learner = await one(
      "INSERT INTO learners (email,display_name) VALUES ($1,'Applicability test') RETURNING id",
      [`${fixture}@example.test`],
    );
    const session = await one(
      "INSERT INTO study_sessions (learner_id,aircraft_id,subject_id,mode,question_ids) VALUES ($1,$2,$3,'study',ARRAY[$4::bigint]) RETURNING id",
      [learner.id, original.id, systemA.id, question.id],
    );
    const attempt = await one(
      'INSERT INTO attempts (session_id,question_id,option_id,is_correct) VALUES ($1,$2,$3,true) RETURNING id',
      [session.id, question.id, choice.id],
    );
    assert.equal((await one('SELECT aircraft_id FROM question_applicability WHERE question_id=$1',[question.id])).aircraft_id, original.id);
    await client.query('INSERT INTO question_applicability (question_id,aircraft_id,subject_id) VALUES ($1,$2,$3)',
      [question.id, additional.id, systemB.id]);

    const { rows: visible } = await client.query(`
      SELECT qa.aircraft_id, q.id AS question, q.source_qid, q.source_reference, a.id AS attempt
      FROM question_applicability qa JOIN questions q ON q.id=qa.question_id
      JOIN attempts a ON a.question_id=q.id WHERE qa.question_id=$1
    `, [question.id]);
    assert.equal(visible.length, 2);
    assert.deepEqual(new Set(visible.map(({ aircraft_id }) => aircraft_id)), new Set([original.id, additional.id]));
    for (const row of visible) {
      assert.equal(row.question, question.id);
      assert.equal(row.source_qid, '12345');
      assert.equal(row.source_reference, 'Original reference');
      assert.equal(row.attempt, attempt.id);
    }
    await client.query('SAVEPOINT invalid_applicability');
    await assert.rejects(
      client.query('UPDATE question_applicability SET subject_id=$1 WHERE question_id=$2 AND aircraft_id=$3',
        [systemA.id, question.id, additional.id]),
      { code: '23503' },
    );
    await client.query('ROLLBACK TO SAVEPOINT invalid_applicability');

    const topicA = await one(
      "INSERT INTO subject_subtopics (subject_id,name) VALUES ($1,'Original topic') RETURNING id", [systemA.id],
    );
    const topicB = await one(
      "INSERT INTO subject_subtopics (subject_id,name) VALUES ($1,'Additional variant topic') RETURNING id", [systemB.id],
    );
    const concept = await one(
      "INSERT INTO knowledge_concepts (subtopic_id,name) VALUES ($1,'Independent concept') RETURNING id", [topicB.id],
    );
    await client.query(
      'UPDATE question_applicability SET subtopic_id=$1, concept_id=$2 WHERE question_id=$3 AND aircraft_id=$4',
      [topicB.id, concept.id, question.id, additional.id],
    );
    const tags = await one(
      'SELECT subtopic_id, concept_id FROM question_applicability WHERE question_id=$1 AND aircraft_id=$2',
      [question.id, original.id],
    );
    assert.deepEqual(tags, { subtopic_id: null, concept_id: null });

    await client.query('SAVEPOINT wrong_taxonomy');
    await assert.rejects(
      client.query('UPDATE question_applicability SET subtopic_id=$1, concept_id=$2 WHERE question_id=$3 AND aircraft_id=$4',
        [topicA.id, concept.id, question.id, original.id]),
      { code: '23503' },
    );
    await client.query('ROLLBACK TO SAVEPOINT wrong_taxonomy');

    const manual = await one(
      "INSERT INTO technical_documents (title,document_type,revision,original_filename,page_count,byte_length,sha256) VALUES ($1,'FCOM','Test','fixture.pdf',3,99,$2) RETURNING id",
      [fixture, fixture.replaceAll('-', '').repeat(2)],
    );
    await client.query('INSERT INTO technical_document_aircraft (document_id,aircraft_id) VALUES ($1,$2)', [manual.id, additional.id]);
    await client.query(
      "INSERT INTO question_document_links (question_id,aircraft_id,document_id,pdf_page,kind) VALUES ($1,$2,$3,2,'reference')",
      [question.id, additional.id, manual.id],
    );
    await client.query('SAVEPOINT wrong_document_variant');
    await assert.rejects(
      client.query("INSERT INTO question_document_links (question_id,aircraft_id,document_id,pdf_page,kind) VALUES ($1,$2,$3,2,'reference')",
        [question.id, original.id, manual.id]),
      { code: '23503' },
    );
    await client.query('ROLLBACK TO SAVEPOINT wrong_document_variant');
  } finally {
    await client.query('ROLLBACK');
    await client.end();
  }
});
