/**
 * Per-machine, writable markdown memory for the Related Works agent.
 * Lives under ~/.litreview (NOT in the repo) so the agent can learn across runs.
 */
import os from "node:os";
import path from "node:path";
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from "node:fs";

export type MemoryFile = "decisions" | "failures" | "preferences";

const MEMORY_ROOT = path.join(os.homedir(), ".litreview", "agents", "related-works", "memory");

const SEEDS: Record<MemoryFile, string> = {
  decisions:
    "# Decisions\n\nDurable rules the agent learned from user feedback. Each bullet is an instruction to follow when writing.\n",
  failures: "# Failures\n\nPatterns that hurt quality and must be avoided.\n",
  preferences: "# Preferences\n\nUser-stated preferences (length, tone, structure).\n",
};

/** Absolute path to a memory file. */
function fileFor(name: MemoryFile): string {
  return path.join(MEMORY_ROOT, `${name}.md`);
}

/** Create the memory directory + seed files if missing. Safe to call repeatedly. */
export function ensureMemory(): void {
  mkdirSync(MEMORY_ROOT, { recursive: true });
  for (const name of Object.keys(SEEDS) as MemoryFile[]) {
    const f = fileFor(name);
    if (!existsSync(f)) writeFileSync(f, SEEDS[name], "utf8");
  }
}

function readFileSafe(f: string): string {
  try {
    return existsSync(f) ? readFileSync(f, "utf8") : "";
  } catch {
    return "";
  }
}

/** Combined memory pack for prompting, bounded to `maxChars` total. */
export function readMemoryPack(maxChars = 8000): string {
  ensureMemory();
  const sections: string[] = [];
  for (const name of ["preferences", "decisions", "failures"] as MemoryFile[]) {
    const body = readFileSafe(fileFor(name)).trim();
    if (body) sections.push(body);
  }
  const joined = sections.join("\n\n---\n\n");
  return joined.length > maxChars ? joined.slice(joined.length - maxChars) : joined;
}

/** Append a markdown bullet/patch to a memory file. */
export function appendMemoryPatch(name: MemoryFile, markdown: string): void {
  ensureMemory();
  const text = markdown.trim();
  if (!text) return;
  appendFileSync(fileFor(name), `\n${text}\n`, "utf8");
}

/** Append a raw feedback event to the append-only log. */
export function appendFeedbackEvent(event: Record<string, unknown>): void {
  ensureMemory();
  const line = JSON.stringify({ ts: new Date().toISOString(), ...event });
  appendFileSync(path.join(MEMORY_ROOT, "feedback-log.jsonl"), `${line}\n`, "utf8");
}

export function memoryRoot(): string {
  return MEMORY_ROOT;
}
