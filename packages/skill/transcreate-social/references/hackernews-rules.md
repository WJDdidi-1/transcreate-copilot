# Hacker News rules (including Show HN)

Hacker News is a technical news site with a comment culture, not a launch platform. The audience
is skeptical of marketing, rewards reproducible detail, and flags posts that feel like ads. These
are the defaults; the site's own guidelines and the moderators' actions always win.

## Unwritten culture

- **Substance over presentation.** Plain text, short paragraphs, a concrete claim, a measurement,
  or a failure. Formatting is not a substitute for content.
- **Show HN is for something usable now.** The link must work without an account, a waitlist, or a
  sales call. A landing page with a signup form is not a Show HN.
- **Disclose that you built it.** The Show HN prefix is the disclosure. Do not write about your own
  product as a neutral user.
- **No vote asks, ever.** "Upvote if you find this useful" and voting rings are removed and can
  get the account penalised.
- **Comments are the reputation.** Answer technical questions with specifics. Direct disagreement
  with a reason is welcome; performance and name-calling are not.
- **Plain titles.** No emoji, no all-caps, no clickbait, no colon-stacked headline, no marketing
  adjectives. Lowercase in comments is normal.
- **One submission, one chance.** Search before posting. Deleting and reposting because the first
  attempt did not get traction is considered abuse.
- **Ask HN and Tell HN have jobs.** Ask HN is a question; Tell HN is a story or a notice. Neither
  is a place for a disguised product pitch.
- **Numbers carry method.** "2x faster" needs the baseline, the workload, and the hardware.

## Show HN format

1. **Title:** `Show HN: <name> – <one plain sentence on what it does>`.
   - Under 80 characters.
   - No exclamation mark, no emoji, no "revolutionary", no "AI-powered" as the only description.
2. **Link:** the working tool, source repository, demo, or article. Not a waitlist.
3. **First comment:** why you built it, how it works, the technical choice that matters, the known
   limitation, and how to run it locally or try it now.
4. **Presence:** stay in the thread and answer questions. Do not ask friends to upvote or comment.
5. **Scope:** one product, one sentence. If the product needs three paragraphs of context, the
   Show HN is premature.

## Structure

1. **What it is** — one or two sentences, before the origin story.
2. **Why you built it** — the specific friction, not the market opportunity.
3. **How it works** — the mechanism, the stack, the trade-off. Reproducible commands where useful.
4. **One known limitation** — the case it does not handle. This is a trust signal, not a weakness.
5. **One next step or question** — an invitation to reproduce the result or challenge the design.

## Formatting rhythm

- Plain text only. No markdown headings, bold, or bullet decoration.
- Paragraphs of one to three sentences, separated by blank lines.
- Links inline where they are needed; no link dump.
- Code, commands, and versions in short monospace blocks when the post is technical.
- No emoji. No "🚀". No "TL;DR" for a 300-word post.

## Red flags

- A Show HN that is only a landing page, a waitlist, or a demo request.
- Asking for upvotes, organising a voting ring, or rallying friends off-site.
- Marketing adjectives, growth jargon, or a press-release tone.
- Undisclosed affiliation.
- A wall of text with no concrete claim, measurement, or failure.
- Reposting the same link because the first attempt did not take off.
- Arguing with critics instead of answering the technical point.
- Using "Ask HN" for a product pitch.
- All-caps emphasis, emoji-stuffed titles, or a colon in every sentence.
- A "Show HN" that cannot be tried on mobile or without creating an account.

## MCP audit alignment

Call `audit_social_post` with `platform: "hackernews"`. It enforces:

| Audit rule | What it catches |
| --- | --- |
| `hackernews.show-hn-format` | `Show HN` without the `Show HN:` prefix. |
| `hackernews.show-hn-position` | "Show HN" in the body instead of the title. |
| `hackernews.signup-wall` | Signup, waitlist, demo request, or account creation in a Show HN. |
| `hackernews.self-promo` | First-person product promotion without a Show HN. |
| `platform.upvote-ask` | Asking for upvotes or votes. |
| `platform.salesy-ratio` | Offer language that reads as an ad. |
| `ai-cliche` / `translationese.*` | Marketing residue and translated essay cadence. |

## Self-check before posting

- [ ] Is the title literally `Show HN: <name> – <what it does>` and under 80 characters?
- [ ] Can a stranger use the link immediately, without an account or a waitlist?
- [ ] Does the first paragraph say what it is, before the origin story?
- [ ] Is there a concrete measurement, command, or failure in the body?
- [ ] Is one real limitation stated?
- [ ] Did you disclose that you built it?
- [ ] Did you avoid every upvote ask and voting-ring tactic?
- [ ] Would a long-time HN reader call this "an ad"?
- [ ] Did you search for a previous submission of the same link?
