import { createRequire } from "module";

const require = createRequire(import.meta.url);
// Prefer the lib entry — the package root `index.js` can run a debug harness when required oddly.
const pdfParse = ((): ((buf: Buffer) => Promise<{ text?: string; numpages?: number }>) => {
  try {
    return require("pdf-parse/lib/pdf-parse.js") as (buf: Buffer) => Promise<{
      text?: string;
      numpages?: number;
    }>;
  } catch {
    return require("pdf-parse") as (buf: Buffer) => Promise<{ text?: string; numpages?: number }>;
  }
})();

/**
 * Extract the PDF's embedded text layer (not OCR).
 * Scanned PDFs with no text layer return an empty string.
 */
export async function extractPdfRawText(pdfBuffer: Buffer): Promise<string> {
  try {
    const result = await pdfParse(pdfBuffer);
    const text = typeof result?.text === "string" ? result.text : "";
    return text.replace(/\u0000/g, "").trim();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(`[pdfRawText] extraction failed: ${msg}`);
    return "";
  }
}
