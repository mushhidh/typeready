const catalog = `
  WITH relations AS (
    SELECT c.* FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = $1 AND c.relkind IN ('r','p','S')
  )
  SELECT 'relation ' || c.relname AS key, to_jsonb(c.relkind::text) AS definition FROM relations c
  UNION ALL
  SELECT 'column ' || c.relname || '.' || a.attname,
    jsonb_build_array(format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity::text,
      a.attgenerated::text, pg_get_expr(d.adbin, d.adrelid))
  FROM relations c JOIN pg_attribute a ON a.attrelid = c.oid
  LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
  WHERE c.relkind IN ('r','p') AND a.attnum > 0 AND NOT a.attisdropped
  UNION ALL
  SELECT 'constraint ' || c.relname || '.' || k.conname,
    jsonb_build_array(pg_get_constraintdef(k.oid), k.convalidated)
  FROM relations c JOIN pg_constraint k ON k.conrelid = c.oid
  UNION ALL
  SELECT 'index ' || x.relname, jsonb_build_array(pg_get_indexdef(x.oid), i.indisvalid, i.indisready)
  FROM relations c JOIN pg_index i ON i.indrelid = c.oid JOIN pg_class x ON x.oid = i.indexrelid
  UNION ALL
  SELECT 'trigger ' || c.relname || '.' || t.tgname,
    jsonb_build_array(pg_get_triggerdef(t.oid), t.tgenabled::text)
  FROM relations c JOIN pg_trigger t ON t.tgrelid = c.oid WHERE NOT t.tgisinternal
  UNION ALL
  SELECT 'function ' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')',
    to_jsonb(pg_get_functiondef(p.oid))
  FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = $1 AND p.prokind = 'f'
  UNION ALL
  SELECT 'sequence ' || c.relname, jsonb_build_array(s.seqtypid::regtype::text,
    s.seqstart, s.seqincrement, s.seqmax, s.seqmin, s.seqcache, s.seqcycle)
  FROM relations c JOIN pg_sequence s ON s.seqrelid = c.oid
`;

async function schemaSnapshot(client, name) {
  // name is either the fixed application schema or a generated hex identifier.
  await client.query(`SET LOCAL search_path TO "${name}"`);
  const { rows } = await client.query(catalog, [name]);
  return new Map(rows.map(({ key, definition }) =>
    [key, JSON.stringify(definition).replaceAll(name + '.', 'SCHEMA.').replaceAll('\\r\\n', '\\n')]));
}

export async function verifyLegacySchema(client, legacy, reference) {
  await client.query(`CREATE SCHEMA "${reference}"`);
  await client.query(`SET LOCAL search_path TO "${reference}"`);
  for (const { sql } of legacy) {
    // The historical scripts are checksum-pinned. Only remove their outer psql/transaction wrappers.
    const body = sql.replace(/^\\set ON_ERROR_STOP on\n/i, '').replace(/^BEGIN;\n/i, '').replace(/\nCOMMIT;\s*$/i, '');
    await client.query(body);
  }
  const expected = await schemaSnapshot(client, reference);
  const actual = await schemaSnapshot(client, 'public');
  const drift = [...expected].filter(([key, value]) => actual.get(key) !== value).map(([key]) => key);
  if (drift.length) throw new Error('Schema does not match migration 017: ' + drift.slice(0, 12).join(', ') +
    (drift.length > 12 ? ` (and ${drift.length - 12} more)` : ''));
  const { rows: [baseline] } = await client.query(`
    SELECT NOT EXISTS (
      SELECT 1 FROM public.aircraft_types a
      WHERE a.code = 'ATR72-600'
        AND NOT EXISTS (
          SELECT 1 FROM public.subjects s
          WHERE s.aircraft_id = a.id AND lower(trim(s.name)) = 'aircraft general'
        )
    ) AS complete
  `);
  if (!baseline.complete) {
    throw new Error('Migration 015 data missing: ATR72-600 has no Aircraft general subject. Resolve the missing data before baselining.');
  }
  await client.query(`DROP SCHEMA "${reference}" CASCADE`);
}
