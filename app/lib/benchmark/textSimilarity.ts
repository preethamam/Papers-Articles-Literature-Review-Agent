/**
 * Deterministic extraction-coverage scoring.
 * Normalization mirrors markdownToPlainText, plus lowercase for matching.
 */

export type ExtractionScore = {
  lengthRatio: number;
  tokenRecall: number;
  /** Fraction of extracted tokens that appear in ground truth (flags hallucinated/extra text). */
  tokenPrecision: number;
  /** Harmonic mean of token precision + recall. */
  tokenF1: number;
  trigramCosine: number;
  /** 1 − normalized Levenshtein distance on a capped character window. */
  editSimilarity: number;
  /** Fraction of ground-truth heading-like lines whose text is present in the extract. */
  sectionHitRate: number;
  /** Headline % for UI (0–100). Blend of length, token recall, trigram cosine. */
  coveragePct: number;
  groundTruthChars: number;
  extractedChars: number;
  missingPassages: string[];
};

/** Normalize like markdownToPlainText, then lowercase + collapse whitespace. */
export function normalizeForSimilarity(text: string): string {
  return text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/[*_~>]/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(normalized: string): string[] {
  if (!normalized) return [];
  return normalized.split(/[^a-z0-9]+/).filter((t) => t.length > 1);
}

function charTrigrams(normalized: string): Map<string, number> {
  const s = normalized.replace(/\s+/g, " ");
  const counts = new Map<string, number>();
  if (s.length < 3) {
    if (s.length > 0) counts.set(s, 1);
    return counts;
  }
  for (let i = 0; i <= s.length - 3; i++) {
    const g = s.slice(i, i + 3);
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  return counts;
}

function cosineMaps(a: Map<string, number>, b: Map<string, number>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (const [, v] of a) na += v * v;
  for (const [, v] of b) nb += v * v;
  const [smaller, larger] = a.size <= b.size ? [a, b] : [b, a];
  for (const [k, v] of smaller) {
    const w = larger.get(k);
    if (w != null) dot += v * w;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

function tokenRecallScore(gtTokens: string[], extractedSet: Set<string>): number {
  if (gtTokens.length === 0) return extractedSet.size === 0 ? 1 : 0;
  let hit = 0;
  for (const t of gtTokens) {
    if (extractedSet.has(t)) hit += 1;
  }
  return hit / gtTokens.length;
}

/** Split ground-truth into passages (~sentence / paragraph chunks) and find poorly covered ones. */
function findMissingPassages(gtRaw: string, extractedNorm: string, maxPassages = 12): string[] {
  const extractedSet = new Set(tokenize(extractedNorm));
  const chunks = gtRaw
    .split(/\n{2,}|(?<=[.!?])\s+(?=[A-Z\[\(])/)
    .map((c) => c.replace(/\s+/g, " ").trim())
    .filter((c) => c.length >= 40);

  const missing: Array<{ text: string; recall: number }> = [];
  for (const chunk of chunks) {
    const norm = normalizeForSimilarity(chunk);
    const toks = tokenize(norm);
    if (toks.length < 5) continue;
    const recall = tokenRecallScore(toks, extractedSet);
    if (recall < 0.45) {
      missing.push({ text: chunk.length > 280 ? `${chunk.slice(0, 277)}…` : chunk, recall });
    }
  }
  missing.sort((a, b) => a.recall - b.recall);
  return missing.slice(0, maxPassages).map((m) => m.text);
}

function clamp01(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}

/** Levenshtein distance with two rolling rows (O(n·m) time, O(min) space). */
function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  let prev = new Array<number>(b.length + 1);
  let curr = new Array<number>(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    curr[0] = i;
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= b.length; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[b.length];
}

/** 1 − normalized edit distance on a capped window (keeps long docs cheap). */
function editSimilarityScore(gtNorm: string, exNorm: string, cap = 4000): number {
  const a = gtNorm.length > cap ? gtNorm.slice(0, cap) : gtNorm;
  const b = exNorm.length > cap ? exNorm.slice(0, cap) : exNorm;
  const maxLen = Math.max(a.length, b.length);
  if (maxLen === 0) return 1;
  return clamp01(1 - levenshtein(a, b) / maxLen);
}

/** Pull heading-like lines from raw ground truth (markdown, ALL-CAPS, or numbered). */
function extractHeadings(gtRaw: string): string[] {
  const heads: string[] = [];
  for (const rawLine of gtRaw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length < 3 || line.length > 120) continue;
    let head = "";
    const md = line.match(/^#{1,6}\s+(.+)$/);
    const numbered = line.match(/^\d+(?:\.\d+)*\.?\s+(.+)$/);
    if (md) {
      head = md[1];
    } else if (numbered && /[A-Za-z]/.test(numbered[1])) {
      head = numbered[1];
    } else {
      const letters = line.replace(/[^A-Za-z]/g, "");
      const isAllCaps = letters.length >= 3 && letters === letters.toUpperCase();
      if (isAllCaps && line.split(/\s+/).length <= 8) head = line;
    }
    const norm = normalizeForSimilarity(head);
    if (norm.length >= 3) heads.push(norm);
  }
  return heads;
}

/** Fraction of GT headings whose full phrase appears in the extracted text. */
function sectionHitRateScore(gtRaw: string, exNorm: string): number {
  const heads = extractHeadings(gtRaw);
  if (heads.length === 0) return 1;
  let hit = 0;
  for (const h of heads) {
    if (exNorm.includes(h)) hit += 1;
  }
  return hit / heads.length;
}

/**
 * Score parser extraction against a ground-truth (or raw-PDF baseline) string.
 * `groundTruth` is the reference; `extracted` is parser output.
 */
export function scoreExtraction(groundTruth: string, extracted: string): ExtractionScore {
  const gtNorm = normalizeForSimilarity(groundTruth);
  const exNorm = normalizeForSimilarity(extracted);

  const groundTruthChars = gtNorm.length;
  const extractedChars = exNorm.length;

  const lengthRatio =
    groundTruthChars === 0
      ? extractedChars === 0
        ? 1
        : 0
      : extractedChars / groundTruthChars;

  const gtTokens = tokenize(gtNorm);
  const exTokens = tokenize(exNorm);
  const gtSet = new Set(gtTokens);
  const exSet = new Set(exTokens);
  const tokenRecall = tokenRecallScore(gtTokens, exSet);
  const tokenPrecision = tokenRecallScore(exTokens, gtSet);
  const tokenF1 =
    tokenPrecision + tokenRecall === 0
      ? 0
      : (2 * tokenPrecision * tokenRecall) / (tokenPrecision + tokenRecall);
  const trigramCosine = cosineMaps(charTrigrams(gtNorm), charTrigrams(exNorm));
  const editSimilarity = editSimilarityScore(gtNorm, exNorm);
  const sectionHitRate = sectionHitRateScore(groundTruth, exNorm);

  const cappedLength = clamp01(lengthRatio);
  const coveragePct = Math.round(
    100 * clamp01(0.35 * cappedLength + 0.45 * tokenRecall + 0.2 * trigramCosine),
  );

  const missingPassages =
    groundTruthChars === 0 || tokenRecall >= 0.92
      ? []
      : findMissingPassages(groundTruth, exNorm);

  const round3 = (n: number) => Math.round(n * 1000) / 1000;
  return {
    lengthRatio: round3(lengthRatio),
    tokenRecall: round3(tokenRecall),
    tokenPrecision: round3(tokenPrecision),
    tokenF1: round3(tokenF1),
    trigramCosine: round3(trigramCosine),
    editSimilarity: round3(editSimilarity),
    sectionHitRate: round3(sectionHitRate),
    coveragePct,
    groundTruthChars,
    extractedChars,
    missingPassages,
  };
}
