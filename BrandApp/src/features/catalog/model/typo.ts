/**
 * Offline typo tolerance for "did you mean" (the API does the same with trigram search).
 * Pure functions over a vocabulary of known words (product titles, categories, brands).
 */

/** Optimal string alignment distance: insert, delete, substitute and swap of neighbours each cost 1. */
export function editDistance(a: string, b: string): number {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const d: number[][] = Array.from({ length: rows }, (_row, i) =>
    Array.from({ length: cols }, (_col, j) => (i === 0 ? j : j === 0 ? i : 0)),
  );
  for (let i = 1; i < rows; i++) {
    for (let j = 1; j < cols; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, d[i - 2]![j - 2]! + 1);
      }
      d[i]![j] = best;
    }
  }
  return d[a.length]![b.length]!;
}

/** Words of a text, lower-cased, letters and digits only. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

/** Longer words tolerate more mistakes; very short words none (too many false matches). */
function allowedDistance(length: number): number {
  if (length <= 3) return 0;
  return length <= 7 ? 1 : 2;
}

/**
 * The query with every unknown word replaced by its closest vocabulary word, or undefined when the
 * query is already fine (every word is known or a prefix of one) or cannot be repaired.
 */
export function didYouMean(query: string, vocabulary: Iterable<string>): string | undefined {
  const words = [...new Set(vocabulary)];
  const tokens = tokenize(query);
  if (tokens.length === 0) return undefined;
  let changed = false;
  const fixed: string[] = [];
  for (const token of tokens) {
    if (words.some(word => word.startsWith(token))) {
      fixed.push(token);
      continue;
    }
    const limit = allowedDistance(token.length);
    let best: { word: string; distance: number } | undefined;
    for (const word of words) {
      const distance = editDistance(token, word);
      if (distance <= limit && (!best || distance < best.distance)) best = { word, distance };
    }
    if (!best) return undefined;
    fixed.push(best.word);
    changed = true;
  }
  return changed ? fixed.join(' ') : undefined;
}
