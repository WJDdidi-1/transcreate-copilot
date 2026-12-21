# TransCreate audit rulebook

Version **0.2.4**, last reviewed **2026-12-19**.

Every `audit_social_post` issue, and every shared rule constraint in `get_platform_playbook`,
carries an `attribution` object:

```json
{
  "ruleId": "hackernews.signup-wall",
  "kind": "platform-requirement",
  "sourceTitle": "Show HN guidelines",
  "sourceUrl": "https://news.ycombinator.com/showhn.html",
  "checkedAt": "2026-12-19",
  "ruleVersion": "0.2.4"
}
```

`kind` has two values:

- **`platform-requirement`** — the rule restates a published rule or guideline of the platform.
  The `sourceUrl` is that platform page, and `checkedAt` is the date the page was last read.
- **`house-style`** — the rule is a TransCreate editorial choice (a clarity, tone, or working
  threshold heuristic). The `sourceUrl` points to the section of this rulebook that explains it.
  Passing the platform's own rules does not require clearing a house-style rule; it reflects our
  view of writing that lands well in the community.

`ruleVersion` is the release version whose audit engine produces this rule, so a reviewer can
check out that tag in git and reproduce a result from the same draft. `checkedAt` is per rule
source, `reviewedAt` is when the whole rulebook was last audited.

The rulebook is exposed in `audit_social_post` output as `rulebook`
(`{ version, reviewedAt, docUrl }`) and per issue as `attribution`.

## Platform sources

| Platform | `sourceTitle` | `sourceUrl` |
| --- | --- | --- |
| Hacker News | Hacker News guidelines | https://news.ycombinator.com/newsguidelines.html |
| Hacker News | Show HN guidelines | https://news.ycombinator.com/showhn.html |
| Reddit | Reddit Rules | https://redditinc.com/policies/reddit-rules |
| Reddit | Reddit Content Policy | https://redditinc.com/policies/content-policy |
| X | The X Rules | https://help.x.com/en/rules-and-policies/x-rules |
| Product Hunt | Product Hunt Community Guidelines | https://help.producthunt.com/en/articles/3615694-community-guidelines |
| Dev.to | DEV Terms of Use | https://dev.to/terms |

## Platform requirements

| Rule id(s) | Basis |
| --- | --- |
| `platform.upvote-ask` | HN guidelines (don't solicit upvotes, comments, or submissions); Reddit Rules (content manipulation); Product Hunt Community Guidelines (vote manipulation); X Rules; DEV Terms. |
| `platform.engagement-bait` | X Rules (platform manipulation and spam); Reddit Rules; HN guidelines; Product Hunt Community Guidelines; DEV Terms. |
| `reddit.affiliation` | Reddit Rules: disclose affiliation and participate authentically instead of posing as a customer. |
| `reddit.affiliate` | Reddit Content Policy: spam and undisclosed promotion. |
| `x.mass-tagging` | The X Rules: platform manipulation and spam, including tagging unrelated accounts for reach. |
| `hackernews.show-hn-format` | Show HN guidelines: the title begins with `Show HN`. |
| `hackernews.show-hn-position` | Show HN guidelines: `Show HN` is the title prefix, not a phrase in the body. |
| `hackernews.self-promo` | Hacker News guidelines: don't use HN primarily for promotion; Show HN is the disclosed route. |
| `hackernews.signup-wall` | Show HN guidelines: people should be able to try it without barriers such as signups or emails. |
| `producthunt.vote-pod` | Product Hunt Community Guidelines: vote manipulation and fake scarcity. |
| `devto.undisclosed-affiliate` | DEV Terms of Use: affiliate links must be clearly disclosed. |

## House style: AI cliches

Rule id: `ai-cliche` (the phrase list is shared with `@transcreate/core` and the de-AI scan).

We treat announcement cliches, marketing adjectives, and corporate abstractions as house-style
problems unless they also break a platform rule. Fix the sentence around a concrete fact rather
than swapping in a synonym. See `packages/core` (`BASE_BANNED_AI_PHRASES` and
`WRITING_VOICE_BANNED_PHRASES`) for the maintained list.

## House style: translationese

Rule ids: `translationese.*` (for example `translationese.paired-connector`,
`translationese.effort-framing`, `translationese.help-you-improve`,
`translationese.fast-paced-world`).

These patterns come from repeated Chinese-English translation habits observed in launch copy:
paired connectors, essay enumeration, formal memo phrasing, effort framing, and benefit-speak.
They are our editorial judgement, not a platform policy. Some also overlap AI cliches
(for example `translationese.fast-paced-world`), which is why severity can be critical. Like the
cliche scan, a translationese pattern inside double quotes, inline code, or a blockquote is an
illustrative example: it is reported as `info` with `quoted: true` and costs no score.

## House style: tone and formatting

Rule ids: `content.empty`, `style.passive-voice`, `style.adjective-stacking`,
`platform.all-caps`, `platform.rocket-emoji`, `platform.emoji-density`,
`hn-show-title-hype`, `producthunt.ai-wrapper`, `devto.clickbait`, `devto.follow-ask`.

These rules encode community reading habits rather than quoted platform text: plain active
sentences, one informative adjective, no all-caps or emoji walls, no hype adjectives in a Show HN
title, no "AI-powered" wrapper pitch, no clickbait titles, and no follow-for-more asks.

## House style: working thresholds

Rule ids: `platform.length`, `platform.link-density`, `platform.link-first`,
`platform.salesy-ratio`, `platform.hashtag-spam`, `x.hashtag-wall`, `x.link-in-hook`,
`hn-show-title-length`.

These are TransCreate's working limits, not published platform maxima. Examples: the Show HN
first-line working limit is 80 characters; the per-platform link, hashtag, emoji, and salesy
thresholds live in `AUDIT_CONFIG` in `packages/mcp-server/src/tools/audit.ts`. They exist so the
audit fails predictably before a post reads like an ad. A platform may allow more than our
threshold; treat a failure here as an editorial warning unless severity says otherwise.
