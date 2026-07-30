import { Router, Request, Response } from "express";
import {
  getArticle,
  getLatestParseOutput,
  getSetting,
  insertBenchmark,
  listBenchmarks,
  getBenchmark,
  deleteBenchmark,
} from "../db.js";
import { scoreExtraction } from "../lib/benchmark/textSimilarity.js";
import { scoreExtractionWithLlm } from "../lib/benchmark/llmSimilarity.js";
import { DEFAULT_MODEL_ID } from "../lib/modelDefaults.js";

const router = Router();

function resolveExtractedText(articleId: string): {
  text: string;
  parser_engine: string | null;
} | null {
  const latest = getLatestParseOutput(articleId);
  if (latest) {
    const fromNorm = latest.normalized_text?.trim() ?? "";
    if (fromNorm) return { text: fromNorm, parser_engine: latest.parser_engine };
    const fromPayload = latest.payload_json?.trim() ?? "";
    if (fromPayload) return { text: fromPayload, parser_engine: latest.parser_engine };
  }
  const article = getArticle(articleId);
  const tei = article?.xml?.trim() ?? "";
  if (tei) {
    const text = tei
      .replace(/<teiHeader[\s\S]*?<\/teiHeader>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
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

  const scores = scoreExtraction(groundTruth, extracted.text);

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
      groundTruth,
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
    ground_truth: groundTruth,
    extracted_text: extracted.text,
    length_ratio: scores.lengthRatio,
    token_recall: scores.tokenRecall,
    trigram_cosine: scores.trigramCosine,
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
    ground_truth_chars: scores.groundTruthChars,
    extracted_chars: scores.extractedChars,
    missing_passages: scores.missingPassages,
    llm_score,
    llm: llmMeta,
    created_at: new Date().toISOString(),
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
