import type { Transaction } from '../../core/types';

export function getPayeeSuggestions(
  transactions: readonly Transaction[],
  limit = 60,
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const tx of transactions) {
    if (tx.deletedAt !== undefined) {
      continue;
    }
    const trimmed = tx.payee?.trim();
    if (!trimmed) {
      continue;
    }
    const key = trimmed.toLocaleLowerCase('tr-TR');
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    result.push(trimmed);
    if (result.length >= limit) {
      break;
    }
  }

  return result;
}
