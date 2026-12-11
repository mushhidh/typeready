type Option = { id: string; text: string; correct: boolean };

export type QuestionContent = {
  prompt: string;
  explanation: string | null;
  reference: string | null;
  options: Option[];
  type?: string;
  knowledgeVersion?: number;
};

export function questionContent(record: {
  prompt: string;
  explanation: string | null;
  source_reference: string | null;
  question_type?: string;
  knowledge_version?: number;
  answer_options: { id: bigint; answer_text: string; is_correct: boolean }[];
}): QuestionContent {
  return {
    prompt: record.prompt, explanation: record.explanation, reference: record.source_reference,
    type: record.question_type ?? 'single', knowledgeVersion: record.knowledge_version ?? 0,
    options: record.answer_options.map(({ id, answer_text, is_correct }) =>
      ({ id: String(id), text: answer_text, correct: is_correct })),
  };
}

export function storedContent(value: unknown): QuestionContent | null {
  if (!value || typeof value !== 'object' || !('prompt' in value) || typeof value.prompt !== 'string' ||
      !('explanation' in value) || !(typeof value.explanation === 'string' || value.explanation === null) ||
      !('reference' in value) || !(typeof value.reference === 'string' || value.reference === null) ||
      !('options' in value) || !Array.isArray(value.options)) return null;
  const options = value.options as unknown[];
  if (!options.every((option): option is Option =>
    Boolean(option && typeof option === 'object' &&
      'id' in option && typeof option.id === 'string' &&
      'text' in option && typeof option.text === 'string' &&
      'correct' in option && typeof option.correct === 'boolean'))) return null;

  return {
    prompt: value.prompt,
    explanation: typeof value.explanation === 'string' ? value.explanation : null,
    reference: typeof value.reference === 'string' ? value.reference : null,
    options,
    type: 'type' in value && typeof value.type === 'string' ? value.type : 'single',
    knowledgeVersion: 'knowledgeVersion' in value && Number.isInteger(value.knowledgeVersion) ? Number(value.knowledgeVersion) : 0,
  };
}
