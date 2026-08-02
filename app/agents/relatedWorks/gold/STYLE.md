# Related Works style card

Distilled from the gold exemplars in this folder. These are the structural and
prose conventions the agent should imitate. They describe *how* to write, never
*what* to claim about the user's papers.

## Structure
- Open with 1–2 sentences that frame the space into **themes / traditions**, not a
  chronological list. (e.g. "Prior research spans three broad methodological
  traditions: computer graphics, classical image processing, and deep learning.")
- Group prior work into **thematic subsections** with descriptive headings
  (e.g. "Classical synthetic crack generation methods", "Deep learning-based
  methods"). Use `###` subheadings when there is more than one theme.
- Within each theme, walk through representative works in a dense, citation-rich
  narrative — one clause or sentence per prior work.

## Prose rules
- Every prior-work sentence names the authors + citation and states **what they
  did** followed by **its limitation** (e.g. "Lee et al. [30] used Brownian
  motion; however, the resulting cracks were too linear and hard to tune.").
- Prefer active, specific verbs: *proposed, generated, employed, introduced,
  utilized, simulated*. Avoid vague summaries.
- Be critical but fair: surface the concrete weakness that motivates the current
  work, without editorializing.
- Do **not** produce an abstract-style list of papers; each entry must connect to
  the surrounding theme and to the gap the paper fills.
- End the section by positioning the proposed work against the reviewed landscape.

## Hard constraints
- Never invent citations, author names, or results. Only cite papers from the
  provided scoped context (real IDs enforced by the cite guard).
- Gold examples teach style and structure only; never copy their sentences or
  claim their contributions.
