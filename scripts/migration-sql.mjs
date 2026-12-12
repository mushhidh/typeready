// Split SQL at statement boundaries without splitting quoted text or function bodies.
export function splitStatements(sql) {
  const statements = [];
  let start = 0;
  let code = '';
  let cursor = 0;
  const lexical = /--[^\n]*|\/\*|'|"|\$(?:[A-Za-z_][A-Za-z_0-9]*)?\$|;|\\/g;
  for (let match; (match = lexical.exec(sql));) {
    const token = match[0];
    const at = match.index;
    code += sql.slice(cursor, at);
    cursor = lexical.lastIndex;
    if (token === '\\') throw new Error('psql commands are not supported in numbered migrations');
    if (token === ';') {
      if (code.trim()) statements.push({ sql: sql.slice(start, at), code: code.trim() });
      code = '';
      start = at + 1;
      continue;
    }
    code += ' ';
    if (token.startsWith('--')) continue;
    if (token === '/*') {
      const blocks = /\/\*|\*\//g;
      blocks.lastIndex = lexical.lastIndex;
      let depth = 1;
      for (let block; depth && (block = blocks.exec(sql));) depth += block[0] === '/*' ? 1 : -1;
      if (depth) throw new Error('Unclosed SQL comment');
      lexical.lastIndex = cursor = blocks.lastIndex;
      continue;
    }
    code += '#';
    if (token.startsWith('$')) {
      const end = sql.indexOf(token, lexical.lastIndex);
      if (end < 0) throw new Error('Unclosed dollar-quoted SQL');
      lexical.lastIndex = cursor = end + token.length;
      continue;
    }
    const escaped = token === "'" && /(?:^|[^\w$])[Ee]$/.test(sql.slice(0, at));
    let end = lexical.lastIndex;
    while (end < sql.length) {
      if (escaped && sql[end] === '\\') { end += 2; continue; }
      if (sql[end] === token) {
        if (sql[end + 1] === token) { end += 2; continue; }
        break;
      }
      end++;
    }
    if (end >= sql.length) throw new Error('Unclosed SQL quote');
    lexical.lastIndex = cursor = end + 1;
  }
  code += sql.slice(cursor);
  if (code.trim()) statements.push({ sql: sql.slice(start), code: code.trim() });
  return statements;
}

export function transactionalStatements(sql, mode) {
  const statements = splitStatements(sql);
  if (!statements.length) throw new Error('Migration file is empty');
  for (const statement of statements) {
    const code = statement.code;
    if (/^(?:BEGIN|START|COMMIT|END|ROLLBACK|ABORT|PREPARE|SAVEPOINT|RELEASE|SET|RESET|DISCARD|VACUUM|CALL|DO|COPY)\b/i.test(code)
      || /\bCONCURRENTLY\b/i.test(code)
      || /^(?:CREATE|DROP)\s+(?:DATABASE|TABLESPACE)\b/i.test(code)) {
      throw new Error('Transaction control, dynamic SQL and nontransactional operations require a separate manual procedure');
    }
    if (mode === 'automatic' && !isAdditive(code)) {
      throw new Error('SQL falls outside the unattended additive policy; manual review is required');
    }
  }
  return statements;
}

function isAdditive(code) {
  // The policy checksum still requires review even for one of these forms.
  if (/^CREATE\s+TABLE\b/i.test(code)) return !/\b(?:AS|INHERITS|PARTITION)\b/i.test(code);
  if (/^CREATE\s+INDEX\b/i.test(code)) return true;
  return /^ALTER\s+TABLE\s+\S+\s+ADD\s+COLUMN\b/i.test(code)
    && !/,|\b(?:NOT\s+NULL|CHECK|UNIQUE|PRIMARY|REFERENCES|GENERATED|DEFAULT|DROP|ALTER)\b/i.test(code.replace(/^ALTER\b/i, ''));
}
