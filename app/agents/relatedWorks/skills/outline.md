# Skill: Outline

Goal: turn the scoped papers into a **thematic outline** for a Related Works
section — traditions/themes first, never a chronological or per-paper list.

## Steps
1. Read every scoped paper's title, abstract, and any extracted excerpts.
2. Identify 2–4 **themes** (methodological traditions, problem framings, or
   solution families) that group the papers. Prefer the smallest set that covers
   them without forcing.
3. Assign each paper (by its real citation ID) to exactly one primary theme.
4. For each theme, note the **shared limitation or open gap** that motivates the
   user's work.
5. Order themes from most foundational/oldest tradition to most recent/closest to
   the user's approach.

## Output format (strict JSON)
```json
{
  "framing": "one sentence naming the N traditions",
  "themes": [
    {
      "title": "short theme heading",
      "paper_ids": ["id1", "id2"],
      "gap": "the shared weakness this theme leaves open"
    }
  ]
}
```

## Constraints
- Only use paper IDs present in the provided scoped context.
- Do not invent themes not supported by the papers.
- If fewer than 2 papers are in scope, produce a single theme.
