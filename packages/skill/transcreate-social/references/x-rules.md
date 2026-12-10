# X (Twitter) rules for transcreated posts

X is a performance medium. The first line decides whether the rest is read. Write for the
scroll, not for a document.

## Unwritten culture

- **One idea per post.** If you have three ideas, write a thread with a reason to keep reading
  each step, or pick the strongest one.
- **Personality beats polish.** Specific opinions, receipts, and lived details travel. Corporate
  neutrality dies in the timeline.
- **Show the work.** Screenshots, numbers, before/after examples, and short demos outperform
  abstract claims.
- **The hook is a promise.** It must contain tension, a number, or a concrete stake. Vague hooks
  feel like bait and get quote-dunked.
- **Replies and quote posts build reputation.** A sharp, generous reply often beats another post.
- **Hashtags are mostly noise.** Use at most one or two only when native to the conversation.
- **External links reduce reach.** Put the link in a reply when possible.
- **Threads need a payoff in every post**, not a table of contents.
- **Do not import LinkedIn cadence.** No "I'm humbled", no broetry line breaks around a vague
  insight, no hollow inspiration.

## Structure

1. **Hook:** one short line. Concrete promise, tension, number, or contrarian claim.
2. **Pacing:** one idea per line block, blank line between beats. Line breaks are rhythm, not
   decoration.
3. **Length:** keep each post under roughly 280 characters. Cut every clause that adds no
   information or voice.
4. **Evidence early:** a screenshot, metric, failed attempt, or direct quote.
5. **Threads:** number only if it helps navigation; make each post quotable on its own.
6. **Close:** a low-friction invitation — a question, a request for counterexamples, or a link in
   a reply.
7. **Language:** plain verbs and concrete nouns; cut adverbs and three-word abstractions.

## Red flags

- Engagement bait: "comment YES", "follow for more", "agree?" with no substance.
- Hashtag stuffing, keyword salad, or tagging unrelated big accounts for reach.
- A vague hook followed by a pitch.
- LinkedIn-style broetry, fake vulnerability, or a humblebrag with a lesson attached.
- All-caps hype, rocket emojis, and thread emojis as a substitute for a claim.
- Link-only posts, or the same link posted repeatedly.
- Uncredited reposts, stolen screenshots, or passing off someone else's demo as yours.
- Subtweeting, pile-ons, and manufactured outrage to farm impressions.
- Overclaiming without a screenshot, baseline, or caveat.
- A launch thread with no plan to answer replies.

## Self-check before posting

- Would the first line stop someone who does not know you?
- Is there exactly one idea?
- Is the strongest evidence in the first third?
- Can any sentence be cut without losing information or voice?
- Does the close invite a real reply rather than a vanity metric?

## MCP audit alignment

Call `audit_social_post` with `platform: "x"`. It enforces:

| Audit rule | What it catches |
| --- | --- |
| `platform.hashtag-spam` / `x.hashtag-wall` | More than two hashtags, or three adjacent tags. |
| `platform.engagement-bait` | "Comment YES", "follow for more", "agree?". |
| `x.mass-tagging` | Tagging more than three accounts for reach. |
| `x.link-in-hook` | A link in the first line that pulls readers out of the post. |
| `platform.rocket-emoji` | Repeated rocket emoji and launch-bro signalling. |
| `ai-cliche` / `translationese.*` | Marketing residue and translated essay cadence. |

Pass requires no critical issue and a score of at least 60; aim for 80+. Re-run after every fix.
