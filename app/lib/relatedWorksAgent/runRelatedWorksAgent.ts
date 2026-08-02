/**
 * Multi-step Related Works agent: outline → draft → critique → revise.
 * Uses markdown skills + gold exemplars + writable ~/.litreview memory, and
 * streams stage/content events so the UI can show progress.
 */
import { createOpenRouter } from "../openrouter.js";
import { buildChatModelRequest, openRouterRoutingExtras } from "../chatModelGuard.js";
import { ACADEMIC_STYLE_BLOCK } from "../prompts.js";
import { loadAgentSkills } from "./skills.js";
import { readMemoryPack } from "./memory.js";

export type AgentStage = "outline" | "draft" | "critique" | "revise" | "final";

export type AgentEvent =
  | { type: "stage"; stage: AgentStage; note?: string }
  | { type: "content"; content: string }
  | { type: "usage"; usage: unknown };

export type RunRelatedWorksOptions = {
  apiKey: string;
  model?: string | null;
  articleIds: string[];
  message: string;
  detailLevel: 0 | 1 | 2 | 3;
  docBlock: string | null;
  onEvent: (ev: AgentEvent) => void;
  isAborted?: () => boolean;
};

function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fence ? fence[1].trim() : trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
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

export async function runRelatedWorksAgent(
  opts: RunRelatedWorksOptions,
): Promise<{ finalText: string; routedModel: string }> {
  const { onEvent, isAborted } = opts;
  const aborted = () => (isAborted ? isAborted() : false);

  const skills = loadAgentSkills();
  const memory = readMemoryPack();
  const chatModel = buildChatModelRequest(opts.model);
  const routing = openRouterRoutingExtras(chatModel);
  const openrouter = createOpenRouter(opts.apiKey);
  let routedModel = chatModel.model;

  const memoryBlock = memory.trim()
    ? `\n\n### Learned memory (apply these rules)\n${memory}`
    : "";
  const contextBlock = opts.docBlock ? `\n\n### Scoped papers\n${opts.docBlock}` : "";

  async function callModel(system: string, user: string, temperature: number): Promise<string> {
    const result = await openrouter.chat.send({
      chatGenerationParams: {
        model: chatModel.model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
        stream: false,
        temperature,
        ...routing,
      } as never,
    });
    const rm = (result as { model?: string })?.model;
    if (rm) routedModel = rm;
    return extractMessageContent(result);
  }

  // 1) OUTLINE ------------------------------------------------------------
  onEvent({ type: "stage", stage: "outline", note: "Grouping papers into themes" });
  let outlineJson = "";
  if (!aborted()) {
    const outlineSystem = `${skills.outline}\n\n${skills.style}${memoryBlock}`;
    const outlineUser = `User instruction:\n${opts.message}${contextBlock}\n\nReturn the themes JSON now.`;
    const raw = await callModel(outlineSystem, outlineUser, 0.2);
    const parsed = extractJsonObject(raw);
    outlineJson = parsed ? JSON.stringify(parsed, null, 2) : raw.trim();
    const themeCount = parsed && Array.isArray((parsed as { themes?: unknown[] }).themes)
      ? (parsed as { themes: unknown[] }).themes.length
      : undefined;
    onEvent({
      type: "stage",
      stage: "outline",
      note: themeCount != null ? `${themeCount} theme(s) identified` : "Outline ready",
    });
  }

  // 2) DRAFT --------------------------------------------------------------
  onEvent({ type: "stage", stage: "draft", note: "Drafting the section" });
  let draft = "";
  if (!aborted()) {
    const draftSystem = `${ACADEMIC_STYLE_BLOCK}\n\n${skills.draft}\n\n### Style card\n${skills.style}\n\n### Gold exemplars (structure only)\n${skills.goldExamples}${memoryBlock}`;
    const draftUser = `User instruction:\n${opts.message}\n\n### Approved outline\n${outlineJson}${contextBlock}\n\nWrite the Related Works Markdown now.`;
    draft = (await callModel(draftSystem, draftUser, 0.5)).trim();
  }

  // 3) CRITIQUE -----------------------------------------------------------
  onEvent({ type: "stage", stage: "critique", note: "Critiquing against gold + memory" });
  let critiqueJson = "";
  if (!aborted() && draft) {
    const critiqueSystem = `${skills.critique}\n\n### Style card\n${skills.style}${memoryBlock}`;
    const critiqueUser = `### Outline\n${outlineJson}\n\n### Draft to critique\n${draft}${contextBlock}\n\nReturn the critique JSON now.`;
    const raw = await callModel(critiqueSystem, critiqueUser, 0);
    const parsed = extractJsonObject(raw);
    critiqueJson = parsed ? JSON.stringify(parsed, null, 2) : raw.trim();
    const issues =
      parsed && Array.isArray((parsed as { issues?: unknown[] }).issues)
        ? (parsed as { issues: unknown[] }).issues.length
        : 0;
    const pass = parsed && (parsed as { pass?: boolean }).pass === true;
    onEvent({
      type: "stage",
      stage: "critique",
      note: pass ? "Passed critique" : `${issues} issue(s) to fix`,
    });
  }

  // 4) REVISE (streamed) --------------------------------------------------
  onEvent({ type: "stage", stage: "revise", note: "Applying critique" });
  let finalText = draft;
  if (!aborted() && draft) {
    const reviseSystem = `${ACADEMIC_STYLE_BLOCK}\n\n${skills.revise}\n\n### Style card\n${skills.style}${memoryBlock}`;
    const reviseUser = `### Critique to apply\n${critiqueJson}\n\n### Current draft\n${draft}${contextBlock}\n\nReturn the revised Related Works Markdown now.`;

    onEvent({ type: "stage", stage: "final", note: "Streaming final section" });
    const stream = await openrouter.chat.send({
      chatGenerationParams: {
        model: chatModel.model,
        messages: [
          { role: "system", content: reviseSystem },
          { role: "user", content: reviseUser },
        ],
        stream: true,
        temperature: 0.4,
        ...routing,
      } as never,
    });

    let streamed = "";
    for await (const chunk of stream as unknown as AsyncIterable<{
      model?: string;
      choices?: Array<{ delta?: { content?: unknown } }>;
      usage?: unknown;
    }>) {
      if (aborted()) break;
      if (chunk.model) routedModel = chunk.model;
      const delta = chunk.choices?.[0]?.delta;
      const content = typeof delta?.content === "string" ? delta.content : "";
      if (content) {
        streamed += content;
        onEvent({ type: "content", content });
      }
      if (chunk.usage) onEvent({ type: "usage", usage: chunk.usage });
    }
    if (streamed.trim()) finalText = streamed.trim();
    else if (draft) {
      // Stream produced nothing — fall back to the draft so the user still gets output.
      onEvent({ type: "content", content: draft });
    }
  } else if (!aborted() && !draft) {
    onEvent({ type: "stage", stage: "final", note: "No draft produced" });
  }

  return { finalText, routedModel };
}
