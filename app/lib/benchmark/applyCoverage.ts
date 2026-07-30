import { extractPdfRawText } from "./pdfRawText.js";
import { scoreExtraction } from "./textSimilarity.js";
import { setArticleBaselineText, updateParseOutputCoverage } from "../../db.js";

export type CoverageFields = {
  extracted_chars: number;
  baseline_chars: number;
  coverage_pct: number | null;
  coverage_method: "raw_text";
  baseline_text: string;
};

/**
 * Extract raw PDF text baseline, score parser output against it, persist baseline + coverage.
 */
export async function applyRawTextCoverage(opts: {
  articleId: string;
  pdfBuffer: Buffer;
  extractedText: string | null | undefined;
  parseOutputId: number;
}): Promise<CoverageFields> {
  const baseline_text = await extractPdfRawText(opts.pdfBuffer);
  const extracted = (opts.extractedText ?? "").trim();

  setArticleBaselineText(opts.articleId, baseline_text);

  const baseline_chars = baseline_text.length;
  const extracted_chars = extracted.length;

  let coverage_pct: number | null = null;
  if (baseline_chars > 0 && extracted_chars > 0) {
    const score = scoreExtraction(baseline_text, extracted);
    coverage_pct = score.coveragePct;
  } else if (baseline_chars === 0) {
    // Scanned / empty text layer — cannot compute raw_text coverage.
    coverage_pct = null;
  } else {
    coverage_pct = 0;
  }

  const fields: CoverageFields = {
    extracted_chars,
    baseline_chars,
    coverage_pct,
    coverage_method: "raw_text",
    baseline_text,
  };

  updateParseOutputCoverage(opts.parseOutputId, {
    extracted_chars: fields.extracted_chars,
    baseline_chars: fields.baseline_chars,
    coverage_pct: fields.coverage_pct,
    coverage_method: fields.coverage_method,
  });

  return fields;
}
