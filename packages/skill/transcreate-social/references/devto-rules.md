# Dev.to rules

Dev.to is a practitioner blog network: developers publish tutorials, postmortems, and release
notes, and readers expect a working example. It is more tolerant of self-promotion than Reddit or
Hacker News, but only when the post teaches something first.

## Unwritten culture

- **Teach the mechanism.** A working code block, a command, an error message, and the output are
  the currency. An announcement without a technique is a thin ad.
- **Specific titles win.** "How I fixed X in Y" is searchable. "Introducing the future of X" is
  not.
- **Tags are discovery, not decoration.** At most four tags that actually describe the post. Do
  not stuff trending tags.
- **Disclose commercial relationships.** Affiliate links, sponsorships, and referrals need a plain
  disclosure next to the link.
- **Cross-posting is normal, duplication is not.** Set the canonical URL to the original so search
  engines do not split the article.
- **Comments are collegial and technical.** Answer the version or reproduction question; do not
  paste a sales paragraph.
- **Long posts are fine when they stay concrete.** Setup, code, output, failure, fix, trade-off.

## Structure for a launch-adjacent post

1. **Title:** the concrete problem and the outcome, searchable and literal.
2. **Symptom and environment:** versions, OS, framework, error. The reader should know in ten
   seconds whether this applies.
3. **The naive fix and why it failed,** with the code or command.
4. **The working fix and the output,** in a runnable block.
5. **The trade-off or limitation** you hit.
6. **Disclosure and link:** say you built the product, put the link after the technique, and add
   the canonical URL if this is a cross-post.
7. **One question** about the technique or the edge case.

## Formatting rhythm

- Markdown headings (`##`) for sections; no heading every two lines.
- Code blocks with a language tag, imports included, short enough to run.
- Paragraphs of two to four sentences.
- A short conclusion, not a summary of the summary.
- At most four tags. No tag wall.

## Red flags

- A thin announcement wrapped around a product link.
- Clickbait: "You won't believe", "Top 10", "This one trick".
- Undisclosed affiliate links, sponsorships, or referral codes.
- Tag stuffing with unrelated or trending tags.
- A code block that cannot run, omits imports, or hides the error.
- Cross-posting without a canonical URL, or a different claim in each copy.
- Asking for follows, newsletter signups, or claps in the body.
- Marketing adjectives doing the work a benchmark or screenshot should do.
- Ignoring comments that report the tutorial fails on another version.
- Pasting a press release and calling it an article.

## MCP audit alignment

Call `audit_social_post` with `platform: "devto"`. It enforces:

| Audit rule | What it catches |
| --- | --- |
| `devto.clickbait` | "You won't believe", "Top 10", "This one trick". |
| `devto.undisclosed-affiliate` | Affiliate or sponsorship language without a disclosure. |
| `devto.follow-ask` | "Follow me", newsletter asks, "drop a comment below". |
| `platform.link-density` | Link dumping in a short post. |
| `ai-cliche` / `translationese.*` | Marketing residue and translated essay cadence. |

## Self-check before publishing

- [ ] Does the post contain a runnable example, command, or concrete output?
- [ ] Does the title name the problem and the outcome?
- [ ] Are there at most four honest tags?
- [ ] Is every commercial relationship disclosed next to the link?
- [ ] Is the canonical URL set when cross-posting?
- [ ] Does the ending ask a technical question instead of a follow?
- [ ] Would a reader who skips the product link still learn something?
