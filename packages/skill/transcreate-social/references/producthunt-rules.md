# Product Hunt rules for transcreated launches

Product Hunt is maker-to-maker. The audience is other builders asking: what did you make, does it
work, and are you going to be here to answer questions?

## Unwritten culture

- **The first comment is the launch story.** Who you are, why this exists, what changed today,
  and what feedback you need.
- **Transparency wins.** State pricing, limitations, and stage. A flawless pitch reads as a
  wrapper; a specific caveat reads as a real product.
- **Respond to every substantive comment on launch day**, including criticism. Silence reads as
  a hit-and-run.
- **Upvotes must be earned, never coordinated.** Vote pods and bought engagement are the
  community's cardinal sin.
- **The gallery sells.** A clear demo GIF or short video beats three paragraphs of adjectives.
- **Launch-day offers are welcome when simple and honest**, not when they gate core value.
- **Credit people.** Name collaborators, designers, hunters, and early users.
- **AI wrappers are everywhere.** State the specific job, workflow, or audience you serve.

## Structure

1. **Tagline:** about 60 characters; user + job + outcome, no adjectives.
2. **Description:** the workflow you replace or repair → the mechanism → the outcome.
3. **Bullets:** three to five, each starts with a verb and contains a concrete detail.
4. **Gallery:** lead with a real demo GIF or before/after screenshot, not a logo card.
5. **First comment:** origin story, what is rough, and a specific ask for feedback.
6. **Logistics:** pricing, availability, platforms, docs link. Do not hide them.
7. **Tone:** warm, direct, first-person plural. Thank people by name for useful feedback.
8. **Close:** try one workflow, tell us where it breaks, or request a feature.

## Red flags

- Asking for upvotes, organizing vote pods, or trading launches with other makers.
- Pure hype with no demo, no pricing, and no explanation of how it works.
- "AI-powered" as the only differentiator, or claiming to reinvent a category.
- Fake scarcity, fake launch-day discounts, or a waitlist hiding an unfinished product.
- Ignoring comments or replying with canned marketing lines.
- Sockpuppets, fake testimonials, or invented "early users".
- Logo-only galleries, stock imagery, or screenshots that reveal no real interface.
- Overclaiming accuracy, speed, or revenue without a baseline or caveat.
- Cross-posting the same launch copy to every community in one day.
- Hiding that the product is a thin wrapper, a concept, or a side project with no support plan.

## Self-check before launching

- Does the tagline name a user and a job, not a category?
- Does the gallery show the actual product within three seconds?
- Is pricing visible before someone asks?
- Is one specific weakness disclosed in the first comment?
- Do you have time to answer comments for the next eight hours?

## MCP audit alignment

Call `audit_social_post` with `platform: "producthunt"`. It enforces:

| Audit rule | What it catches |
| --- | --- |
| `producthunt.vote-pod` | Vote pods, fake scarcity, launch-day pressure. |
| `producthunt.ai-wrapper` | "AI-powered" as the only differentiator. |
| `platform.upvote-ask` | Asking for upvotes or support votes. |
| `platform.salesy-ratio` | Offer language that crowds out the maker story. |
| `platform.emoji-density` | Emoji strings instead of a product claim. |
| `ai-cliche` / `translationese.*` | Marketing residue and translated essay cadence. |

Pass requires no critical issue and a score of at least 60; aim for 80+. Re-run after every fix.
