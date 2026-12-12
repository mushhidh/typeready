export const questionTypes = {
  single: 'Single answer', multiple: 'Multiple answers', true_false: 'True / False', image: 'Image-based',
} as const;

export const questionStatuses = { draft: 'Draft', in_review: 'In review', published: 'Published', retired: 'Retired' } as const;

export function validOptions(type: string, options: { text: string; correct: boolean }[]) {
  return optionIssue(type, options) === null;
}

export function optionIssue(type: string, options: { text: string; correct: boolean }[]) {
  if (!Object.hasOwn(questionTypes, type)) return 'Unknown question type. Use single, multiple, true_false or image.';
  if (options.length < 2 || options.length > 8) return 'Enter 2–8 answer options. Found ' + options.length + '.';
  const seen = new Set<string>();
  for (const { text } of options) {
    if (!text || text.length > 2000) return 'Each answer must contain 1–2,000 characters.';
    if (seen.has(text.toLowerCase())) return 'Repeated answer option “' + text.slice(0, 80) + '”. Enter distinct choices.';
    seen.add(text.toLowerCase());
  }
  const correct = options.filter((option) => option.correct).length;
  if (type === 'true_false' && (options.length !== 2 || options[0].text !== 'True' || options[1].text !== 'False')) {
    return 'True/False questions require A = True and B = False.';
  }
  if (type === 'multiple') return correct >= 2 && correct < options.length ? null : 'Select at least two correct answers and leave one incorrect option.';
  return correct === 1 ? null : 'Expected one correct answer. Found ' + correct + '. Enter one letter or change the question type to multiple.';
}

export function gradeOptions(options: { id: string; correct: boolean }[], selected: string[]) {
  if (!selected.length || new Set(selected).size !== selected.length
      || selected.some((id) => !options.some((option) => option.id === id))) return null;
  return options.filter((option) => option.correct).length === selected.length
    && selected.every((id) => options.some((option) => option.id === id && option.correct));
}

export function difficultyLabel(difficulty: number | null) {
  return difficulty === null ? 'Unrated' : difficulty <= 2 ? 'Easy' : difficulty === 3 ? 'Medium' : difficulty === 4 ? 'Hard' : 'Expert';
}

export function questionNumber(id: bigint, source?: string | null) {
  return source || 'TR-' + String(id).padStart(5, '0');
}

export function bulkDraftWhere(aircraft: bigint | null) {
  return { status: 'draft', regulations: aircraft === null, question_versions: { none: {} },
    ...(aircraft === null ? {} : { question_applicability: { some: { aircraft_id: aircraft } } }) };
}
