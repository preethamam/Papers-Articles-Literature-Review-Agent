/**
 * Loads the Related Works agent's markdown skills + gold exemplars from disk.
 * Files ship under app/agents/relatedWorks (bundled via electron-builder extraResources).
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { resolveFromApp } from "../appPaths.js";

export type AgentSkills = {
  outline: string;
  draft: string;
  critique: string;
  revise: string;
  style: string;
  /** Truncated gold Related-Works exemplars concatenated for prompting. */
  goldExamples: string;
};

const AGENT_DIR = () => resolveFromApp("agents", "relatedWorks");

function readSkill(name: string): string {
  const f = path.join(AGENT_DIR(), "skills", name);
  try {
    return existsSync(f) ? readFileSync(f, "utf8") : "";
  } catch {
    return "";
  }
}

function readGold(perFileCap = 3500, totalCap = 9000): string {
  const dir = path.join(AGENT_DIR(), "gold");
  let out = "";
  try {
    if (!existsSync(dir)) return "";
    const files = readdirSync(dir).filter((f) => f.endsWith(".md") && f.toLowerCase() !== "style.md");
    for (const f of files) {
      const body = readFileSync(path.join(dir, f), "utf8").trim();
      if (!body) continue;
      const snippet = body.length > perFileCap ? `${body.slice(0, perFileCap)}\n…(truncated)` : body;
      out += `\n\n### Gold example: ${f}\n${snippet}`;
      if (out.length > totalCap) break;
    }
  } catch {
    /* ignore */
  }
  return out.trim();
}

function readStyle(): string {
  const f = path.join(AGENT_DIR(), "gold", "STYLE.md");
  try {
    return existsSync(f) ? readFileSync(f, "utf8") : "";
  } catch {
    return "";
  }
}

let cache: AgentSkills | null = null;

export function loadAgentSkills(): AgentSkills {
  if (cache) return cache;
  cache = {
    outline: readSkill("outline.md"),
    draft: readSkill("draft.md"),
    critique: readSkill("critique.md"),
    revise: readSkill("revise.md"),
    style: readStyle(),
    goldExamples: readGold(),
  };
  return cache;
}
