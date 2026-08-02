import { Router, Request, Response } from "express";
import multer from "multer";
import crypto from "node:crypto";
import {
  getArticle,
  getArticlesExportRows,
  getLatestParseOutput,
  getSetting,
  insertBenchmark,
  listBenchmarks,
  getBenchmark,
  deleteBenchmark,
} from "../db.js";
import { scoreExtraction } from "../lib/benchmark/textSimilarity.js";
import { scoreExtractionWithLlm } from "../lib/benchmark/llmSimilarity.js";
import { toComparablePlain } from "../lib/benchmark/formatNormalize.js";
import { pairKey } from "../lib/benchmark/pairing.js";
import { DEFAULT_MODEL_ID } from "../lib/modelDefaults.js";

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

/** Resolve an article's extracted text, always normalized to comparable plain text. */
function resolveExtractedText(articleId: string): {
  text: string;
  parser_engine: string | null;
} | null {
  const latest = getLatestParseOutput(articleId);
  if (latest) {
    const fromNorm = latest.normalized_text?.trim() ?? "";
    if (fromNorm) {
      return { text: toComparablePlain(fromNorm, "plain_text"), parser_engine: latest.parser_engine };
    }
    const fromPayload = latest.payload_json?.trim() ?? "";
    if (fromPayload) {
      return { text: toComparablePlain(fromPayload, latest.output_format), parser_engine: latest.parser_engine };
    }
  }
  const article = getArticle(articleId);
  const tei = article?.xml?.trim() ?? "";
  if (tei) {
    const text = toComparablePlain(tei, "tei_xml");
    if (text) return { text, parser_engine: article?.parser_engine ?? "grobid" };
  }
  return null;
}

router.get("/", (req: Request, res: Response) => {
  const limitRaw = req.query.limit != null ? Number(req.query.limit) : 100;
  const rows = listBenchmarks(Number.isFinite(limitRaw) ? limitRaw : 100);
  res.json(
    rows.map((r) => ({
      id: r.id,
      article_id: r.article_id,
      article_title: r.article_title,
      parser_engine: r.parser_engine,
      length_ratio: r.length_ratio,
      token_recall: r.token_recall,
      trigram_cosine: r.trigram_cosine,
      token_precision: r.token_precision,
      token_f1: r.token_f1,
      edit_similarity: r.edit_similarity,
      section_hit_rate: r.section_hit_rate,
      llm_score: r.llm_score,
      created_at: r.created_at,
      ground_truth_chars: r.ground_truth?.length ?? 0,
      extracted_chars: r.extracted_text?.length ?? 0,
      has_llm_report: Boolean(r.llm_report?.trim()),
    })),
  );
});

router.post("/compare", async (req: Request, res: Response) => {
  const articleId = typeof req.body?.articleId === "string" ? req.body.articleId.trim() : "";
  const groundTruth = typeof req.body?.groundTruth === "string" ? req.body.groundTruth : "";
  const useLlm = Boolean(req.body?.useLlm);
  const model =
    typeof req.body?.model === "string" && req.body.model.trim()
      ? req.body.model.trim()
      : undefined;

  if (!articleId) {
    res.status(400).json({ error: "articleId is required — benchmarks must link to a library article" });
    return;
  }
  if (!groundTruth.trim()) {
    res.status(400).json({ error: "groundTruth is required" });
    return;
  }

  const article = getArticle(articleId);
  if (!article) {
    res.status(404).json({ error: "Article not found" });
    return;
  }

  const extracted = resolveExtractedText(articleId);
  if (!extracted?.text) {
    res.status(400).json({
      error: "Article has no extracted text (parse the PDF first, then run a benchmark)",
    });
    return;
  }

  const gtPlain = toComparablePlain(groundTruth);
  const scores = scoreExtraction(gtPlain, extracted.text);

  let llm_score: number | null = null;
  let llm_report: string | null = null;
  let llmMeta: Record<string, unknown> | null = null;

  if (useLlm) {
    const apiKey = getSetting("openrouter_api_key") || process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      res.status(400).json({ error: "OpenRouter API key not set (required when useLlm is true)" });
      return;
    }
    const llm = await scoreExtractionWithLlm({
      apiKey,
      groundTruth: gtPlain,
      extracted: extracted.text,
      model: model || getSetting("default_model") || DEFAULT_MODEL_ID,
    });
    if (llm.ok) {
      llm_score = llm.report.coverage_score;
      llm_report = JSON.stringify(llm.report);
      llmMeta = { model: llm.model, report: llm.report };
    } else if (llm.skipped) {
      llmMeta = { skipped: true, reason: llm.reason, model: llm.model ?? null };
    } else {
      llmMeta = { error: llm.reason, model: llm.model ?? null };
    }
  }

  const id = insertBenchmark({
    article_id: articleId,
    parser_engine: extracted.parser_engine,
    ground_truth: gtPlain,
    extracted_text: extracted.text,
    length_ratio: scores.lengthRatio,
    token_recall: scores.tokenRecall,
    trigram_cosine: scores.trigramCosine,
    token_precision: scores.tokenPrecision,
    token_f1: scores.tokenF1,
    edit_similarity: scores.editSimilarity,
    section_hit_rate: scores.sectionHitRate,
    llm_score,
    llm_report,
  });

  res.json({
    id,
    article_id: articleId,
    article_title: article.title,
    parser_engine: extracted.parser_engine,
    coverage_pct: scores.coveragePct,
    length_ratio: scores.lengthRatio,
    token_recall: scores.tokenRecall,
    trigram_cosine: scores.trigramCosine,
    token_precision: scores.tokenPrecision,
    token_f1: scores.tokenF1,
    edit_similarity: scores.editSimilarity,
    section_hit_rate: scores.sectionHitRate,
    ground_truth_chars: scores.groundTruthChars,
    extracted_chars: scores.extractedChars,
    missing_passages: scores.missingPassages,
    llm_score,
    llm: llmMeta,
    created_at: new Date().toISOString(),
  });
});

/**
 * Batch evaluate: drop many ground-truth files (.txt/.md), auto-pair each to a
 * library article by normalized filename stem, and score every match.
 */
router.post("/batch-compare", upload.array("truths", 200), async (req: Request, res: Response) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];
  if (files.length === 0) {
    res.status(400).json({ error: "Upload at least one ground-truth file (.txt or .md)" });
    return;
  }

  // Build stem → article map from the library. Collisions are reported, not silently merged.
  const articles = getArticlesExportRows(null);
  const stemMap = new Map<string, { id: string; title: string | null; pdf_path: string }>();
  const collisions = new Set<string>();
  for (const a of articles) {
    if (!a.pdf_path) continue;
    const key = pairKey(a.pdf_path);
    if (!key) continue;
    if (stemMap.has(key)) collisions.add(key);
    else stemMap.set(key, { id: a.id, title: a.title, pdf_path: a.pdf_path });
  }

  const batchId = crypto.randomUUID();
  const matched: Array<Record<string, unknown>> = [];
  const unmatchedTruths: Array<{ filename: string; key: string }> = [];
  const matchedArticleIds = new Set<string>();

  for (const file of files) {
    const filename = file.originalname || "unknown";
    const key = pairKey(filename);
    const target = stemMap.get(key);
    if (!target || collisions.has(key)) {
      unmatchedTruths.push({ filename, key });
      continue;
    }
    const extracted = resolveExtractedText(target.id);
    if (!extracted?.text) {
      unmatchedTruths.push({ filename, key });
      continue;
    }
    const gtPlain = toComparablePlain(file.buffer.toString("utf8"), null);
    const scores = scoreExtraction(gtPlain, extracted.text);
    const id = insertBenchmark({
      article_id: target.id,
      parser_engine: extracted.parser_engine,
      ground_truth: gtPlain,
      extracted_text: extracted.text,
      length_ratio: scores.lengthRatio,
      token_recall: scores.tokenRecall,
      trigram_cosine: scores.trigramCosine,
      token_precision: scores.tokenPrecision,
      token_f1: scores.tokenF1,
      edit_similarity: scores.editSimilarity,
      section_hit_rate: scores.sectionHitRate,
      batch_id: batchId,
    });
    matchedArticleIds.add(target.id);
    matched.push({
      id,
      filename,
      key,
      article_id: target.id,
      article_title: target.title,
      parser_engine: extracted.parser_engine,
      coverage_pct: scores.coveragePct,
      token_recall: scores.tokenRecall,
      token_precision: scores.tokenPrecision,
      token_f1: scores.tokenF1,
      edit_similarity: scores.editSimilarity,
      section_hit_rate: scores.sectionHitRate,
      ground_truth_chars: scores.groundTruthChars,
      extracted_chars: scores.extractedChars,
    });
  }

  const unmatchedArticles = articles
    .filter((a) => a.pdf_path && !matchedArticleIds.has(a.id))
    .map((a) => ({ id: a.id, title: a.title, key: pairKey(a.pdf_path as string) }));

  res.json({
    batch_id: batchId,
    matched,
    unmatched_truths: unmatchedTruths,
    unmatched_articles: unmatchedArticles,
    collisions: Array.from(collisions),
  });
});

router.get("/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid benchmark id" });
    return;
  }
  const row = getBenchmark(id);
  if (!row) {
    res.status(404).json({ error: "Benchmark not found" });
    return;
  }
  let llmReport: unknown = null;
  if (row.llm_report?.trim()) {
    try {
      llmReport = JSON.parse(row.llm_report);
    } catch {
      llmReport = { notes: row.llm_report };
    }
  }
  const scores = scoreExtraction(row.ground_truth, row.extracted_text);
  res.json({
    ...row,
    llm_report: llmReport,
    coverage_pct: scores.coveragePct,
    token_precision: scores.tokenPrecision,
    token_f1: scores.tokenF1,
    edit_similarity: scores.editSimilarity,
    section_hit_rate: scores.sectionHitRate,
    missing_passages: scores.missingPassages,
    ground_truth_chars: scores.groundTruthChars,
    extracted_chars: scores.extractedChars,
  });
});

router.delete("/:id", (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!Number.isFinite(id)) {
    res.status(400).json({ error: "Invalid benchmark id" });
    return;
  }
  const ok = deleteBenchmark(id);
  if (!ok) {
    res.status(404).json({ error: "Benchmark not found" });
    return;
  }
  res.status(204).send();
});

export default router;
