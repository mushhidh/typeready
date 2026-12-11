export const examTypes = [
  { id: 'all', label: 'All systems' },
  { id: 'selected', label: 'Selected systems' },
  { id: 'weak', label: 'Weak areas only' },
  { id: 'incorrect', label: 'Previously incorrect questions' },
  { id: 'recurrent', label: 'Recurrent training preparation' },
  { id: 'interview', label: 'Technical interview preparation' },
] as const;

export const passingScores = [70, 75, 80, 90];
export const maxExamQuestions = 150;

export function examTimeLabel(minutes: number) {
  return minutes === 0 ? 'Unlimited' : minutes + ' min';
}
