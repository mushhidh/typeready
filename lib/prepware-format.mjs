const header = /^\*?QUESTION (\d+)\s*\|\s*QID:\s*(\d+)\s*\|\s*SYSTEM:\s*(.+)$/m;

export function parseBank(text) {
  const questions = [];
  const ids = new Set();
  for (const block of text.replaceAll('\r\n', '\n').split(/^={5,}\s*$/m)) {
    const match = header.exec(block);
    if (!match) {
      if (block.includes('QID:') && !block.includes('QUESTION BANK REVIEW')) {
        throw new Error('Unrecognized question header.');
      }
      continue;
    }

    const [, number, qid, rawSystem] = match;
    if (Number(number) !== questions.length + 1 || ids.has(qid)) {
      throw new Error(`Invalid sequence or duplicate QID at question ${number} (${qid}).`);
    }
    ids.add(qid);

    function field(prefix) {
      const matches = block.split('\n').filter((line) => line.startsWith(prefix));
      const value = matches[0]?.slice(prefix.length).trim();
      if (matches.length !== 1 || !value) throw new Error(`QID ${qid}: invalid ${prefix} field.`);
      return value;
    }

    const options = ['A.', 'B.', 'C.', 'D.'].map(field);
    const answer = field('CORRECT ANSWER:');
    const matches = options.flatMap((option, index) =>
      option.toLowerCase() === answer.toLowerCase() ? [index] : [],
    );
    if (matches.length !== 1) {
      throw new Error(`QID ${qid}: correct answer must identify exactly one option.`);
    }

    questions.push({
      qid,
      system: rawSystem.trim(),
      prompt: field('QUESTION:'),
      explanation: field('EXPLANATION:'),
      reference: field('FCOM REFERENCE:'),
      options,
      correct: matches[0],
    });
  }
  if (!questions.length) throw new Error("No question records found.");
  return questions;
}

