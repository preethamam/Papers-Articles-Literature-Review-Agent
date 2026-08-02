import { Router, Request, Response } from "express";
import { getSetting } from "../db.js";
import { createOpenRouter } from "../lib/openrouter.js";
import { buildChatModelRequest, openRouterRoutingExtras } from "../lib/chatModelGuard.js";
import { DEFAULT_MODEL_ID } from "../lib/modelDefaults.js";
import { appendFeedbackEvent, appendMemoryPatch, type MemoryFile } from "../lib/relatedWorksAgent/memory.js";

const router = Router();

const MEMORY_UPDATE_SYSTEM = `You maintain a Related Works writing agent's long-term memory from user feedback.
Given a user's rating and note about a generated Related Works section, propose SHORT markdown bullet rules to append to the agent's memory.
Return ONLY valid JSON:
{
  "decisions": string[],   // durable rules to always follow (from positive feedback or explicit asks)
  "failures": string[],    // patterns to avoid (from negative feedback)
  "preferences": string[]  // user style/length/tone preferences
}
Rules:
- Each string is one concise imperative bullet (no leading dash), e.g. "Group prior work by method family, not chronologically."
- Only include rules clearly supported by the feedback. Return empty arrays if the feedback is not actionable.
- Never invent citations or paper-specific content. Rules are about writing style/structure only.
- Max 3 items per array.`;

function extractJson(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function extractMessageContent(result: unknown): string {
  if (!result || typeof result !== "object") return "";
  const r = result as Record<string, unknown>;
  const choices = r.choices;
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === "object") {
    const choice = choices[0] as Record<string, unknown>;
    const msg = choice.message as Record<string, unknown> | undefined;
    if (typeof msg?.content === "string") return msg.content;
  }
  return "";
}

function bulletList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
}

router.post("/feedback", async (req: Request, res: Response) => {
  const rating = req.body?.rating === "up" || req.body?.rating === "down" ? req.body.rating : null;
  const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";
  const outputHash = typeof req.body?.outputHash === "string" ? req.body.outputHash : null;
  const articleIds = Array.isArray(req.body?.articleIds)
    ? req.body.articleIds.map((x: unknown) => String(x)).filter(Boolean)
    : [];

  if (!rating && !note) {
    res.status(400).json({ error: "Provide a rating ('up'/'down') and/or a note" });
    return;
  }

  appendFeedbackEvent({ rating, note, outputHash, articleIds });

  // Propose memory patches via a small LLM call (best-effort; never blocks the feedback log).
  const applied: Record<MemoryFile, string[]> = { decisions: [], failures: [], preferences: [] };
  const apiKey = getSetting("openrouter_api_key") || process.env.OPENROUTER_API_KEY;
  if (apiKey && (note || rating)) {
    try {
      const chatModel = buildChatModelRequest(getSetting("default_model") || DEFAULT_MODEL_ID);
      const openrouter = createOpenRouter(apiKey);
      const userMsg = `Rating: ${rating ?? "none"}\nUser note: ${note || "(none)"}\n\nPropose memory bullets.`;
      const result = await openrouter.chat.send({
        chatGenerationParams: {
          model: chatModel.model,
          messages: [
            { role: "system", content: MEMORY_UPDATE_SYSTEM },
            { role: "user", content: userMsg },
          ],
          stream: false,
          temperature: 0,
          ...openRouterRoutingExtras(chatModel),
        } as never,
      });
      const parsed = extractJson(extractMessageContent(result));
      if (parsed) {
        for (const name of ["decisions", "failures", "preferences"] as MemoryFile[]) {
          const bullets = bulletList(parsed[name]);
          for (const b of bullets) {
            appendMemoryPatch(name, `- ${b}`);
            applied[name].push(b);
          }
        }
      }
    } catch {
      // Memory-update failure is non-fatal — the raw feedback is already logged.
    }
  }

  res.json({ ok: true, applied });
});

export default router;
