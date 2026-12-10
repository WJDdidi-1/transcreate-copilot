# Reddit rules for transcreated posts

Reddit is not one audience; it is tens of thousands of moderated communities. These are the
defaults that hold across most of them. The specific subreddit's rules and pinned posts always
win.

## Unwritten culture

- **A person, not a brand.** Write as a member with a stake in the problem. "I built this" is
  trusted; a hidden founder posing as a happy customer is the fastest path to a ban.
- **Value before ask.** Share the method, the numbers, or the failure first. Links and product
  names come after the reader has a reason to care.
- **Read the room.** r/SideProject tolerates launches; r/programming, r/technology, and many
  niche subs remove them. Check the sidebar, wiki, and recent posts before drafting.
- **Specificity is the anti-shill signal.** Exact stack, cost, timeline, and what failed beat
  any amount of polished positioning.
- **Disclose affiliation in the first paragraph.** State role, product, and relationship to the
  community. Do not bury it after a story.
- **Comments are the real reputation.** Reply in good faith, including to criticism. A drive-by
  post with no replies reads as an ad.
- **Self-promotion ratio.** Roughly 9:1 participation to promotion is the common norm. A new
  account dropping links is removed on sight.
- **Dry humor and caveats are native.** Confidence is fine; flawless confidence is suspicious.
- **Edit transparently.** If corrected, update the post and say what changed.

## Structure

1. **Title:** a specific honest claim or question. No clickbait, no vague teaser, no title-case
   marketing headline.
2. **First two sentences:** the concrete problem or the concrete result. No mission statement.
3. **Body:** short paragraphs of one to three sentences, blank lines between. Long walls get
   skimmed and downvoted.
4. **Evidence:** numbers, stack, cost, timeline, screenshots, what broke, what you would change.
5. **Formatting:** bullets only for genuinely list-shaped content; no whitepaper headers on a
   personal story.
6. **Ending:** a real question or an invitation to compare notes. Not "check out my product",
   "join the waitlist", or "follow me".
7. **Links:** at the end, with context about what the reader will see. Never wrap the post
   around a link.
8. **TL;DR:** only for long posts, and it must be plain, not promotional.

## Red flags

- Marketing adjectives, launch-speak, or press-release tone.
- Undisclosed affiliation, sockpuppets, or friends vouching in the comments.
- Link drops with no participation history in the subreddit.
- Asking for upvotes, awards, or "feedback" that must be positive.
- Emoji-stuffed lines, em-dash cadence, and symmetrical three-item lists that read generated.
- Overclaiming results without evidence, or hiding pricing and limitations.
- Ignoring subreddit rules (no self-promo, no surveys, required flair, account age).
- Arguing with or deleting criticism instead of answering it.
- "DM me", "link in bio", referral codes, growth-hack language.
- Reposting the same copy to several subreddits on the same day.

## Self-check before posting

- Is the writer's affiliation in the first paragraph?
- Does the first two sentences deliver a concrete problem or result?
- Is every number and claim traceable to the source?
- Would this survive a "is this an ad?" comment?
- Did you read the subreddit's rules today, not last year?
- Is there a real question at the end that you actually want answered?

## MCP audit alignment

Call `audit_social_post` with `platform: "reddit"`. It enforces:

| Audit rule | What it catches |
| --- | --- |
| `reddit.affiliation` | "My tool/product" without "I built this". |
| `reddit.affiliate` | Referral codes, affiliate language, "link in bio". |
| `platform.link-first` | A short post that leads with a link or drops several links. |
| `platform.link-density` | More links than the post can justify. |
| `platform.upvote-ask` | Asking for upvotes, awards, or votes. |
| `platform.salesy-ratio` | Offer language that reads as an ad. |
| `ai-cliche` / `translationese.*` | Marketing residue and translated essay cadence. |

Pass requires no critical issue and a score of at least 60; aim for 80+. Re-run after every fix.
