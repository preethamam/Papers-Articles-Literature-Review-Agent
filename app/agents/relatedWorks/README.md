# Related Works Agent

A local, markdown-native multi-step agent that drafts a Related Works section for a
set of scoped library articles. It runs a programmed loop
(**outline → draft → critique → revise**) rather than a single prompt call.

## Contract
- **Inputs:** scoped article context (titles, abstracts, extracted text, real
  citation IDs) built by `chatArticleContext.ts`, plus the user's instruction.
- **Knowledge:** the markdown `skills/` in this folder + the gold RW exemplars in
  `gold/` + writable per-machine memory under `~/.litreview/agents/related-works/memory/`.
- **Output:** Markdown Related Works section that only cites real scoped IDs
  (enforced downstream by `chatCiteGuard.ts` and `relatedWorkQualityGate.ts`).

## Layout
```
app/agents/relatedWorks/
  skills/
    outline.md    # form themes / traditions from the scoped papers
    draft.md      # prose rules distilled from gold
    critique.md   # checklist vs gold + memory
    revise.md     # apply the critique
  gold/           # extracted Related Works sections + STYLE.md
  README.md       # this file
```

## Memory (runtime, not versioned)
Stored under `~/.litreview/agents/related-works/memory/`:
- `decisions.md` — durable rules learned from user feedback
- `failures.md` — patterns that hurt quality
- `preferences.md` — user-stated preferences (length, tone)
- `feedback-log.jsonl` — append-only raw feedback events

## No cheating
Gold examples teach **style and structure only**. The agent must never fabricate
citations, authors, or paper content beyond the scoped excerpts it is given.
