# Skill: Critique

Goal: audit the draft against the gold style, the outline, and learned memory.
Produce a concrete, actionable issue list — do not rewrite here.

## Checklist
1. **Thematic, not list-like:** is the section organized by themes with an opening
   framing sentence? Flag any abstract-style paper enumeration.
2. **Critical coverage:** does each cited paper state a limitation/gap, not just a
   summary?
3. **Citation integrity:** every citation ID must be in the scoped set. Flag any
   invented, missing, or malformed IDs.
4. **Coverage:** are all in-scope papers from the outline actually discussed?
5. **Positioning:** does the closing connect the reviewed gaps to the user's work?
6. **Memory rules:** apply every rule in `decisions.md`, `failures.md`, and
   `preferences.md` from runtime memory; flag violations.
7. **Length/tone:** matches the requested length and preferences.

## Output format (strict JSON)
```json
{
  "pass": false,
  "issues": [
    { "severity": "high|medium|low", "problem": "...", "fix": "specific instruction" }
  ]
}
```
Set `pass: true` only when there are no high-severity issues.
