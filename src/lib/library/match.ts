/**
 * Typo-tolerant word matching (FR-LIB-02). The same rules decide which songs match in sample mode
 * and which words are highlighted, so what the visitor sees marked is what matched.
 */

/** Lower case with accents removed, so "Sol" finds "Sól". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function tokenize(text: string, options: { keepAccents?: boolean } = {}): string[] {
  const base = options.keepAccents ? text.toLowerCase() : fold(text);
  return base.match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Edit distance, giving up early once it is above `max`. Returns `max + 1` when too far. */
export function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      const value = Math.min((previous[j] ?? 0) + 1, (current[j - 1] ?? 0) + 1, (previous[j - 1] ?? 0) + cost);
      current.push(value);
      if (value < rowMin) rowMin = value;
    }
    if (rowMin > max) return max + 1;
    previous = current;
  }
  return previous[b.length] ?? max + 1;
}

/** One typo for words of 4 to 6 letters, two for longer ones; very short words must be exact. */
export function allowedTypos(length: number): number {
  if (length <= 3) return 0;
  return length <= 6 ? 1 : 2;
}

/**
 * How well a typed word matches a word in a song: 3 exact, 2 starts with it, 1 close with a typo,
 * 0 no match. Both inputs must already be folded.
 */
export function wordMatch(token: string, word: string): 0 | 1 | 2 | 3 {
  if (!token || !word) return 0;
  if (token === word) return 3;
  if (word.startsWith(token)) return 2;
  const max = allowedTypos(token.length);
  if (max === 0) return 0;
  if (editDistance(token, word, max) <= max) return 1;
  // A half-typed word with a typo: compare with the same number of letters from the start.
  if (word.length > token.length && editDistance(token, word.slice(0, token.length), max) <= max) return 1;
  return 0;
}

/** Best score of one typed word against all words of a text. */
export function bestWordScore(token: string, words: ReadonlyArray<string>): number {
  let best = 0;
  for (const word of words) {
    const score = wordMatch(token, word);
    if (score > best) best = score;
    if (best === 3) break;
  }
  return best;
}

export type Segment = { text: string; match: boolean };

/** Splits text so matched words can be marked (FR-LIB-02). */
export function highlight(text: string, query: string): Segment[] {
  const tokens = tokenize(query);
  if (tokens.length === 0 || !text) return [{ text, match: false }];
  const segments: Segment[] = [];
  let last = 0;
  for (const found of text.matchAll(/[\p{L}\p{N}]+/gu)) {
    const index = found.index ?? 0;
    const word = fold(found[0]);
    const matched = tokens.some((token) => wordMatch(token, word) > 0);
    if (!matched) continue;
    if (index > last) segments.push({ text: text.slice(last, index), match: false });
    segments.push({ text: found[0], match: true });
    last = index + found[0].length;
  }
  if (last < text.length) segments.push({ text: text.slice(last), match: false });
  return segments.length > 0 ? segments : [{ text, match: false }];
}
