/**
 * Deterministic extraction-coverage scoring.
 * Normalization mirrors markdownToPlainText, plus lowercase for matching.
 */

export type ExtractionScore = {
  lengthRatio: number;
  tokenRecall: number;
  trigramCosine: number;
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
  const tokenRecall = tokenRecallScore(gtTokens, new Set(exTokens));
  const trigramCosine = cosineMaps(charTrigrams(gtNorm), charTrigrams(exNorm));

  const cappedLength = clamp01(lengthRatio);
  const coveragePct = Math.round(
    100 * clamp01(0.35 * cappedLength + 0.45 * tokenRecall + 0.2 * trigramCosine),
  );

  const missingPassages =
    groundTruthChars === 0 || tokenRecall >= 0.92
      ? []
      : findMissingPassages(groundTruth, exNorm);

  return {
    lengthRatio: Math.round(lengthRatio * 1000) / 1000,
    tokenRecall: Math.round(tokenRecall * 1000) / 1000,
    trigramCosine: Math.round(trigramCosine * 1000) / 1000,
    coveragePct,
    groundTruthChars,
    extractedChars,
    missingPassages,
  };
}
