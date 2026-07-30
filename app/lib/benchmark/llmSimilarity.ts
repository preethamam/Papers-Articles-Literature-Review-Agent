import { createOpenRouter } from "../openrouter.js";
import { buildChatModelRequest, openRouterRoutingExtras } from "../chatModelGuard.js";

export type LlmSimilarityReport = {
  coverage_score: number;
  faithfulness: number;
  omissions: string[];
  notes: string;
};

/** Skip LLM when either side exceeds this many characters (after trim). */
export const LLM_SIMILARITY_MAX_CHARS = 60_000;

const SYSTEM = `You evaluate PDF parser extraction quality for research papers.
Compare GROUND_TRUTH (reference text the user provides or expects) against EXTRACTED (parser output).
Return ONLY valid JSON with this shape:
{
  "coverage_score": number 0-100,
  "faithfulness": number 0-100,
  "omissions": string[],
  "notes": string
}
coverage_score: how much of the ground-truth content appears in the extraction (body text, not headers/footers).
faithfulness: whether extracted content invents or hallucinates vs ground truth.
omissions: short quotes or section names missing from extraction (max 8).
notes: one short paragraph.`;

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("LLM response contained no JSON object");
  return JSON.parse(candidate.slice(start, end + 1)) as unknown;
}

function coerceReport(raw: unknown): LlmSimilarityReport {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const coverage = Number(o.coverage_score);
  const faithfulness = Number(o.faithfulness);
  const omissions = Array.isArray(o.omissions)
    ? o.omissions.filter((x): x is string => typeof x === "string").slice(0, 12)
    : [];
  const notes = typeof o.notes === "string" ? o.notes : "";
  return {
    coverage_score: Number.isFinite(coverage) ? Math.max(0, Math.min(100, Math.round(coverage))) : 0,
    faithfulness: Number.isFinite(faithfulness)
      ? Math.max(0, Math.min(100, Math.round(faithfulness)))
      : 0,
    omissions,
    notes,
  };
}

export type LlmSimilarityResult =
  | { ok: true; report: LlmSimilarityReport; model: string; skipped?: undefined }
  | { ok: false; skipped: true; reason: string; report?: undefined; model?: string }
  | { ok: false; skipped?: false; reason: string; report?: undefined; model?: string };

function extractMessageContent(result: unknown): string {
  if (!result || typeof result !== "object") return "";
  const r = result as Record<string, unknown>;
  const choices = r.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const choice = choices[0] as Record<string, unknown>;
    const msg = choice.message as Record<string, unknown> | undefined;
    if (typeof msg?.content === "string") return msg.content;
    if (Array.isArray(msg?.content)) {
      return (msg.content as Array<string | { text?: string }>)
        .map((p) => (typeof p === "string" ? p : p?.text ?? ""))
        .join("");
    }
    if (typeof choice.text === "string") return choice.text;
  }
  if (typeof r.content === "string") return r.content;
  return "";
}

/**
 * Optional LLM judge for extraction coverage. Non-streaming JSON response.
 * Skips (does not error) when documents are too long.
 */
export async function scoreExtractionWithLlm(opts: {
  apiKey: string;
  groundTruth: string;
  extracted: string;
  model?: string | null;
}): Promise<LlmSimilarityResult> {
  const gt = opts.groundTruth.trim();
  const ex = opts.extracted.trim();
  if (gt.length > LLM_SIMILARITY_MAX_CHARS || ex.length > LLM_SIMILARITY_MAX_CHARS) {
    return {
      ok: false,
      skipped: true,
      reason: `Documents exceed ${LLM_SIMILARITY_MAX_CHARS} chars; LLM similarity skipped (use deterministic scores).`,
    };
  }
  if (!gt || !ex) {
    return { ok: false, skipped: true, reason: "Empty ground truth or extracted text; LLM skipped." };
  }

  const chatModel = buildChatModelRequest(opts.model);
  const openrouter = createOpenRouter(opts.apiKey);

  const userMsg = `GROUND_TRUTH:\n${gt.slice(0, LLM_SIMILARITY_MAX_CHARS)}\n\n---\n\nEXTRACTED:\n${ex.slice(0, LLM_SIMILARITY_MAX_CHARS)}`;

  try {
    const result = await openrouter.chat.send({
      chatGenerationParams: {
        model: chatModel.model,
        messages: [
          { role: "system", content: SYSTEM },
          { role: "user", content: userMsg },
        ],
        stream: false,
        temperature: 0,
        ...openRouterRoutingExtras(chatModel),
      } as never,
    });

    const content = extractMessageContent(result);

    if (!content.trim()) {
      return { ok: false, reason: "LLM returned empty response", model: chatModel.model };
    }

    const report = coerceReport(extractJsonObject(content));
    return { ok: true, report, model: chatModel.model };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "LLM similarity failed";
    return { ok: false, reason: msg, model: chatModel.model };
  }
}
