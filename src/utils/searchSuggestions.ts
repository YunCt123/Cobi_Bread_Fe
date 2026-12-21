function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  const curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i += 1) {
    curr[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= b.length; j += 1) prev[j] = curr[j];
  }
  return prev[b.length];
}

/**
 * Finds near-match keywords derived strictly from live catalog names/categories.
 * Returns up to `limit` unique candidate strings.
 */
export function findSimilarKeywords(
  query: string,
  candidates: ReadonlyArray<string>,
  limit = 4
): string[] {
  const normQuery = normalizeText(query);
  if (normQuery.length < 2) return [];

  const seen = new Set<string>();
  const scored: Array<{ label: string; score: number }> = [];

  for (const raw of candidates) {
    const label = raw.trim();
    if (!label) continue;
    const normLabel = normalizeText(label);
    if (!normLabel || seen.has(normLabel) || normLabel === normQuery) continue;
    seen.add(normLabel);

    const words = normLabel.split(/\s+/);
    let bestScore = Infinity;

    if (normLabel.includes(normQuery) || normQuery.includes(normLabel)) {
      bestScore = 0.5;
    } else {
      for (const word of words) {
        if (word.length < 2) continue;
        if (word.startsWith(normQuery.slice(0, 2))) {
          const dist = levenshtein(normQuery, word);
          if (dist <= Math.max(2, Math.floor(normQuery.length / 3))) {
            bestScore = Math.min(bestScore, dist);
          }
        } else {
          const dist = levenshtein(normQuery, word);
          if (dist <= 2 && Math.abs(normQuery.length - word.length) <= 2) {
            bestScore = Math.min(bestScore, dist + 0.5);
          }
        }
      }
    }

    if (bestScore < Infinity) {
      scored.push({ label, score: bestScore });
    }
  }

  return scored
    .sort((a, b) => a.score - b.score || a.label.length - b.label.length)
    .slice(0, limit)
    .map((item) => item.label);
}
