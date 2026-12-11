import { createHash, randomInt } from 'node:crypto';

export function shuffle<T>(items: T[]) {
  for (let i = items.length - 1; i > 0; i--) {
    const chosen = randomInt(i + 1);
    [items[i], items[chosen]] = [items[chosen], items[i]];
  }
  return items;
}

export function sessionOptionOrder<T extends { id: string }>(options: T[], session: bigint) {
  const keyed = options.map((option) => ({
    option, key: createHash('sha256').update(session + ':' + option.id).digest('hex'),
  }));
  return keyed.sort((a, b) => a.key.localeCompare(b.key)).map(({ option }) => option);
}

export function studyConfidence(value: FormDataEntryValue | null) {
  return value === 'guessing' || value === 'unsure' || value === 'confident' ? value : null;
}

export function validResponseTime(value: FormDataEntryValue | null) {
  if (typeof value !== 'string' || !/^\d{13}$/.test(value)) return null;
  const elapsed = Date.now() - Number(value);
  return elapsed >= 0 && elapsed <= 900000 ? elapsed : null;
}

export function masteryTone(percent: number) {
  if (percent >= 75) return 'good';
  if (percent >= 55) return 'developing';
  return 'weak';
}
