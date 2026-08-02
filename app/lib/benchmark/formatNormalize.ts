/**
 * Convert any parser payload or ground-truth input (TEI XML, OpenDataLoader JSON,
 * Markdown, or plain text) into comparable plain text so the benchmark always scores
 * plain-text vs plain-text. This intentionally does NOT convert to TEI — structural
 * formats never line up across engines and would invent false mismatches.
 */
import { markdownToPlainText } from "../pdfParsers/vlmShared.js";

export type ComparableFormat = "tei_xml" | "json" | "markdown" | "plain_text";

/** Strip TEI header + all tags → readable plain text. */
export function teiToPlain(xml: string): string {
  return xml
    .replace(/<teiHeader[\s\S]*?<\/teiHeader>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Markdown → plain text (reuses the parser's shared stripper). */
export function markdownToPlain(md: string): string {
  return markdownToPlainText(md);
}

type JsonElement = Record<string, unknown>;

function normalizeElements(data: unknown): JsonElement[] {
  if (Array.isArray(data)) return data as JsonElement[];
  if (data && typeof data === "object") {
    const o = data as Record<string, unknown>;
    for (const key of ["elements", "blocks", "content", "items"]) {
      const arr = o[key];
      if (Array.isArray(arr)) return arr as JsonElement[];
    }
  }
  return [];
}

function contentOf(el: JsonElement): string {
  const c = el.content ?? el.text ?? el.Text;
  if (typeof c === "string") return c.trim();
  return c != null ? String(c).trim() : "";
}

/** OpenDataLoader / OCR JSON → plain text by concatenating element content in order. */
export function odlJsonToPlain(jsonStr: string): string {
  let data: unknown;
  try {
    data = JSON.parse(jsonStr);
  } catch {
    // Not valid JSON — treat the raw string as plain text.
    return jsonStr.replace(/\s+/g, " ").trim();
  }
  const elements = normalizeElements(data);
  if (elements.length === 0) {
    // JSON without a recognizable element array — fall back to any string leaves.
    return jsonStr.replace(/\s+/g, " ").trim();
  }
  const parts: string[] = [];
  for (const el of elements) {
    const c = contentOf(el);
    if (c) parts.push(c);
  }
  return parts.join("\n\n").trim();
}

/** Heuristically detect the input format. */
export function detectFormat(input: string): ComparableFormat {
  const s = input.trimStart();
  if (!s) return "plain_text";
  if (/^<\?xml|<TEI[\s>]|<teiHeader[\s>]|<tei[\s>]/i.test(s)) return "tei_xml";
  if (s.startsWith("{") || s.startsWith("[")) {
    try {
      JSON.parse(input);
      return "json";
    } catch {
      /* fall through */
    }
  }
  // Markdown cues: headings, bullet lists, fenced code, or link syntax.
  if (/^#{1,6}\s|\n#{1,6}\s|```|\n[-*]\s|\]\([^)]*\)/.test(input)) return "markdown";
  return "plain_text";
}

/**
 * Convert an input to comparable plain text. `hint` (e.g. a parser output_format)
 * takes precedence over auto-detection when provided.
 */
export function toComparablePlain(input: string, hint?: string | null): string {
  if (!input?.trim()) return "";
  const fmt =
    hint === "tei_xml" || hint === "json" || hint === "markdown" || hint === "plain_text"
      ? (hint as ComparableFormat)
      : detectFormat(input);

  switch (fmt) {
    case "tei_xml":
      return teiToPlain(input);
    case "json":
      return odlJsonToPlain(input);
    case "markdown":
      return markdownToPlain(input);
    default:
      return input.replace(/\s+/g, " ").trim();
  }
}
