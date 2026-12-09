# Writing voice: registers, slang, and structure

This reference merges the owner's local `writing` skill into TransCreate Social. It covers the
parts that change a draft: how the register changes by medium, which English habits read as
machine-written, how abbreviations and slang work, and the launch/reply templates that get
answered instead of scrolled past.

## Sources

- Owner's local `writing` skill (`~/.orca/bots/felixgit/skills/writing/SKILL.md`), which distilled
  V2EX 分享创造 launch threads, GitHub maintainer threads (vitejs/vite, sveltejs/svelte), and
  Hacker News discussions.
- Merged, deduplicated, and adapted for Reddit, X, Product Hunt, V2EX, Dev.to, and HN. Where this
  file and a platform reference disagree, the platform reference wins.

## 1. Pick the register before the tone

Register is decided by the communicative act, not by the topic or the reader's job title. The same
fact is a changelog line, an issue reply, a launch paragraph, and a comment — four voices.

| Register | Shape | Avoid |
| --- | --- | --- |
| Changelog / release notes | What changed → why → how to upgrade → known limits. Flat, short, factual. | "Thrilled to announce", "major upgrade", "all-new experience". |
| Issue / PR reply | Confirm the problem → minimal repro or next checkpoint → decision (fix / won't fix / upstream / need info) → reopen condition. | "Thanks for your report, we will look into it" with no next step; long defensive essays; arguing about who is right. |
| Launch post (Reddit / V2EX / Dev.to) | Concrete scene → what it is → 3–5 real use cases → the obvious objection and its limitation → how to get it → one specific question. | "In today's fast-moving AI era", "empower", "disrupt", "all-in-one". |
| HN / technical comment | Short sentences, direct disagreement or a concrete fact, no performance. Lowercase is fine. | Corporate openings, turning a comment into a blog post, fake enthusiasm. |

For a launch post, the first paragraph is a scene, not the product name. The reader should
recognize their own problem before they learn what you built.

## 2. Sentence-level English

- Active voice: `the tool writes the file`, not `the file is written by the tool`.
- Contractions in community writing: `it's`, `don't`, `I've`, `we're`. Keep full forms in formal
  release notes, security notices, and contracts.
- One idea per sentence. Split anything past roughly 25 words.
- Verbs over nominalizations: `fix`, `drop`, `ship`, `break`, `catch`. Not `utilize`, `facilitate`,
  `leverage`.
- Admit one real limitation. "Only tested on macOS 15; Windows is untested" buys more trust than
  another superlative.
- Give a next step, not only a conclusion. When declining, give the reason and the condition for
  revisiting.
- Numbers carry their denominator and source. If a number cannot be traced, cut the claim.

### Opening words that sound like a person

- Everyday: `So`, `Yeah`, `Yep`, `Honestly`, `To be direct`, `Turns out`, `FWIW`.
- Acknowledging: `ah`, `my bad`, `good catch`, `fair point`, `I was wrong about X`.
- Disagreeing: `I don't think that's right, because…`, `That's not quite what I meant`.
- Uncertainty: `I think`, `AFAICT`, `IIRC`, `I'm not sure`, `I could be wrong`.
- Agreeing: `+1`, `same`, `this`, `agreed`, `nice catch`, `TIL`.

### Hedges that are honest, not weak

`in my experience`, `at least in my case`, `on my machine`, `YMMV`, `as far as I can tell`,
`if I recall correctly`, `I haven't tested this on Windows`.

Do not hedge a fact you verified, and do not use hedges to avoid a decision.

## 3. Abbreviations

Community and maintainer writing can use these directly. Launch posts should expand any that a
general reader would not know. Formal documents expand on first use.

- Communication: LGTM, SGTM, PTAL, IIRC, AFAIK/AFAICT, IMO/IMHO, TBH, FWIW, FYI, BTW, WDYT, WIP,
  RFC, TBD, ETA, TL;DR, ELI5, TIL, YMMV, OTOH, IOW, AKA.
- Engineering: PR, CI, CD, DX, UX, API, SDK, CLI, TUI, GUI, OSS, LTS, EOL, RC, GA, MVP, POC,
  SLO/SLA, ABI, WASM, DSL.

Rules: never invent an abbreviation; never use an internal codename in public copy; do not stack
three abbreviations in one sentence; if the target audience is not developers, replace them.

## 4. Slang and idiom

Developer-English slang belongs in comments and replies, at most once per post. It does not belong
in launch titles, formal docs, or user-facing notices.

| Term | Meaning | Example |
| --- | --- | --- |
| footgun | a design that makes it easy to hurt yourself | `That default is a footgun.` |
| yak shaving | being forced through unrelated tasks first | `This turned into a yak shave.` |
| bikeshedding | arguing about trivia | `Let's not bikeshed the naming.` |
| dogfooding | using your own product | `We dogfood it on our own repo.` |
| papercut | small but annoying problem | `Death by a thousand papercuts.` |
| rough edges | unfinished parts | `Still some rough edges on Windows.` |
| flaky | intermittently failing | `That test is flaky.` |
| jank / janky | stuttering, unpolished | `Scrolling is janky on 120Hz.` |
| bitrot | decay from neglect | `The docs suffered bitrot.` |
| blast radius | scope of damage | `Keep the blast radius small.` |
| happy path | the normal flow | `The happy path works; errors don't.` |
| ship it | stop polishing, release | `Good enough — ship it.` |

Chinese developer slang (V2EX / 掘金): 楼主/OP, 大佬 (once), 蹲一个, 白嫖 (self-deprecating only),
插眼/马克 (low-value replies), 踩坑/避坑 (needs a specific version in the body), 真香, 劝退.
Avoid 智商税/割韭菜 against competitors, 家人们, and 干货/保姆级 in titles.

If you are unsure whether a community actually uses a term, write the plain version. Forced slang
is worse than no slang.

## 5. Templates

### Launch post (Reddit / V2EX / 掘金 / Dev.to)

1. Scene: one or two first-person sentences with a concrete moment.
2. What it is, in at most two sentences.
3. Three to five real use cases, one line each, specific to an action.
4. The question you expect, answered directly, including the limitation.
5. How to get it: link, price/trial, support, privacy.
6. One specific question you want answered.
7. Codes/discounts at the end, with rules.

### Show HN

- Title: `Show HN: <name> – <one sentence on what it does>`.
- First comment: why you built it, how it works, known limits, how to run it locally.
- Must be directly usable: no signup wall, no landing-page-only launch.
- Stay in the thread and answer questions. Never ask friends to upvote.

### Maintainer issue reply

1. Confirm: reproduce it and give conditions, or say "I can't reproduce this; I need X".
2. Give the minimal repro or a bisect checkpoint: version, command, link, branch.
3. Decide: fix / won't fix / upstream / need more info, each with one reason.
4. Do not defend or debate; answer the facts.
5. When closing, state what would justify reopening.

### Author replying to a user

- Thank once, not three times.
- Answer directly, then add one limitation or timing detail.
- If you cannot do it, say why plainly. "We'll consider it later" is not a decision.
- Promises carry conditions: "I can fix this if I can get a machine on 27.0.1".

## 6. Before publishing

- [ ] Is the first paragraph a scene before the product name?
- [ ] Is there a screenshot, command, version, or clickable link?
- [ ] Is at least one real limitation stated?
- [ ] If you delete every adjective, does the claim still hold?
- [ ] Is one sentence quotable on its own?
- [ ] Are abbreviations right for this audience, expanded where needed?
- [ ] Is slang used at most once, and does this community actually use it?
- [ ] Can the reader tell in 30 seconds whether this is for them?
- [ ] No secrets, internal paths, model config, or private repo names.
- [ ] Does it end with a specific question rather than a CTA?
- [ ] Did the owner approve public posting?
