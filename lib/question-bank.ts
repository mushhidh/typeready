export const questionTypes = {
  single: 'Single answer', multiple: 'Multiple answers', true_false: 'True / False', image: 'Image-based',
} as const;

export const questionStatuses = { draft: 'Draft', in_review: 'In review', published: 'Published', retired: 'Retired' } as const;

export function validOptions(type: string, options: { text: string; correct: boolean }[]) {
  if (!Object.hasOwn(questionTypes, type) || options.length < 2 || options.length > 8
      || options.some(({ text }) => !text || text.length > 2000)
      || new Set(options.map(({ text }) => text.toLowerCase())).size !== options.length) return false;
  const correct = options.filter((option) => option.correct).length;
  if (type === 'true_false') return options.length === 2 && options[0].text === 'True' && options[1].text === 'False' && correct === 1;
  return type === 'multiple' ? correct >= 2 && correct < options.length : correct === 1;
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

export function bulkDraftWhere(aircraft: bigint) {
  return { status: 'draft', question_versions: { none: {} },
    question_applicability: { some: { aircraft_id: aircraft } } };
}
