/**
 * Low-level text-matching primitives for the search engine: normalization,
 * tokenization, fuzzy/typo-tolerant scoring, and match highlighting.
 *
 * Kept free of any product/catalog knowledge so the same primitives can back
 * a future server-side or third-party (Meilisearch/Algolia) implementation.
 */

/** Lowercases, strips diacritics, and collapses whitespace for stable matching. */
export function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits text into normalized alphanumeric tokens. */
export function tokenize(input: string): string[] {
  const normalized = normalizeText(input);
  if (!normalized) return [];
  return normalized.split(/[^a-z0-9]+/).filter(Boolean);
}

/** Number of edits tolerated for a token of a given length (typo tolerance). */
export function maxTypos(token: string): number {
  if (token.length <= 3) return 0;
  if (token.length <= 6) return 1;
  return 2;
}

/**
 * Levenshtein edit distance with early exit once `max` is exceeded (returns
 * `max + 1`). The cap keeps the common "clearly different" case cheap.
 */
export function levenshtein(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  if (Math.abs(a.length - b.length) > max) return max + 1;

  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  let curr = new Array<number>(b.length + 1);

  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > max) return max + 1;
    [prev, curr] = [curr, prev];
  }

  return prev[b.length];
}

/**
 * Similarity of one query token against one target token, in [0, 1].
 * Exact > prefix > containment > typo-tolerant. Returns 0 for no match.
 */
export function tokenScore(queryToken: string, targetToken: string): number {
  if (!queryToken || !targetToken) return 0;
  if (queryToken === targetToken) return 1;
  if (targetToken.startsWith(queryToken)) return 0.9;
  if (queryToken.startsWith(targetToken)) return 0.75;
  if (targetToken.includes(queryToken)) return 0.7;

  const threshold = maxTypos(queryToken);
  if (threshold === 0) return 0;
  const distance = levenshtein(queryToken, targetToken, threshold);
  if (distance > threshold) return 0;
  // dist 1 -> 0.6, dist 2 -> 0.48
  return 0.6 - 0.12 * (distance - 1);
}

/**
 * Scores a set of pre-tokenized query terms against a raw target field, in
 * [0, 1] — the average of each query token's best match, with a bonus when the
 * whole query appears as a prefix/substring of the field.
 */
export function scoreField(queryTokens: string[], target: string): number {
  if (queryTokens.length === 0) return 0;
  const normalizedTarget = normalizeText(target);
  if (!normalizedTarget) return 0;

  const targetTokens = tokenize(target);
  const joinedQuery = queryTokens.join(" ");

  let total = 0;
  for (const queryToken of queryTokens) {
    let best = 0;
    if (normalizedTarget.startsWith(queryToken)) best = 0.9;
    else if (normalizedTarget.includes(queryToken)) best = 0.6;

    for (const targetToken of targetTokens) {
      if (best === 1) break;
      const score = tokenScore(queryToken, targetToken);
      if (score > best) best = score;
    }
    total += best;
  }

  let score = total / queryTokens.length;

  // Reward contiguous multi-word matches ("wireless earbuds" in order).
  if (queryTokens.length > 1 && normalizedTarget.includes(joinedQuery)) {
    score = Math.min(1, score + 0.1);
  }

  return score;
}

export interface HighlightSegment {
  text: string;
  highlighted: boolean;
}

/**
 * Splits `text` into consecutive segments, marking the spans that match any
 * whole query token. Case-insensitive over the original string so segment
 * offsets line up exactly with the source (typo-only matches are not marked).
 */
export function getHighlightSegments(text: string, query: string): HighlightSegment[] {
  if (!query.trim()) return [{ text, highlighted: false }];

  const tokens = Array.from(
    new Set(
      query
        .toLowerCase()
        .split(/\s+/)
        .map((token) => token.trim())
        .filter((token) => token.length > 0),
    ),
  );
  if (tokens.length === 0) return [{ text, highlighted: false }];

  const lower = text.toLowerCase();
  const marks = new Array<boolean>(text.length).fill(false);

  for (const token of tokens) {
    let index = lower.indexOf(token);
    while (index !== -1) {
      for (let i = index; i < index + token.length; i++) marks[i] = true;
      index = lower.indexOf(token, index + token.length);
    }
  }

  const segments: HighlightSegment[] = [];
  let current = "";
  let currentMark = marks[0] ?? false;
  for (let i = 0; i < text.length; i++) {
    if (marks[i] === currentMark) {
      current += text[i];
    } else {
      segments.push({ text: current, highlighted: currentMark });
      current = text[i];
      currentMark = marks[i];
    }
  }
  if (current) segments.push({ text: current, highlighted: currentMark });

  return segments;
}
