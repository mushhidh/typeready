import type { DuplicateImportRecord } from '../../../lib/bank-tabular';

export type ImportState = {
  regulations?: boolean;
  issues?: string[];
  message?: string;
  imported?: number;
  duplicates?: DuplicateImportRecord[];
  fingerprint?: string;
  sample?: { qid: string; system: string; prompt: string }[];
};
