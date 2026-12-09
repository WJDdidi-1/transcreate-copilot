import type { CampaignFile } from "../types.js";

/**
 * First-wave launch copy for v0.1.0.
 *
 * Ground rules:
 * - no invented metrics, users, revenue, or testimonials;
 * - disclose that the author built it;
 * - state at least one real limitation per platform;
 * - end with one specific question.
 */
export const LAUNCH_FILES: readonly CampaignFile[] = [
  {
    path: "x-thread.md",
    platform: "x",
    title: "X / Twitter thread",
    content: `# X thread — v0.1.0

Post 1:
I write Chinese drafts, then spend an hour making them sound like a person wrote them in English. So I built a small tool for the annoying part.

Post 2:
TransCreate Copilot rewrites a native-language draft for a specific community: Reddit, X, or Product Hunt.

It changes the opening, the rhythm, and the sentences that read like a press release. It is not a translation.

Post 3:
The Chrome extension works with no API key. Chrome's built-in AI if it's available, local Ollama if you have it, or a complete prompt you can paste into any chatbot.

Post 4:
It also shows what it removed and why: "excited to announce", three perfectly balanced bullets, the em-dash cadence that makes a post sound generated.

Post 5:
It's open source and early. The platform rules are the part I trust. The model output is the part I trust least. If it flattens your voice, that's a bug.

Post 6:
Try it on one post you're nervous about. Which sentence still sounds translated? I'll turn the worst ones into rules.
`,
  },
  {
    path: "reddit-sideproject.md",
    platform: "reddit",
    title: "r/SideProject",
    content: `# r/SideProject

**Title:** I built a Chrome extension that rewrites a Chinese draft so it reads like a Reddit post, not a translation

I write in Chinese and publish in English. Translation was never the hard part. The hard part was the 40 minutes I spent removing the parts that sound like a press release: the opening, the three-item lists, the "we are excited" energy.

So I built TransCreate Copilot. You paste a draft, pick Reddit, X, or Product Hunt, and it returns three angles in that community's register. It also lists the phrases it removed and why.

What it actually is:

- a rules engine: platform culture, banned-phrase lists, structure, and red flags
- a Chrome MV3 extension that works with no API key (Chrome built-in AI, local Ollama, or a prompt you can paste into any chatbot)
- an open-source repo, MIT, early

What it isn't:

- it won't invent your numbers or your users. If the draft lacks evidence, it leaves a placeholder
- it doesn't guarantee a subreddit will accept the post. r/SideProject and r/programming are different countries; read the pinned rules
- the model output is the least reliable part. The rules are what I trust

I'm the person who built it. No launch metrics and no testimonials, because there aren't any yet.

Try it on a draft you're nervous about. Which sentence still sounds translated? I'll turn the worst ones into rules.
`,
  },
  {
    path: "reddit-opensource.md",
    platform: "reddit",
    title: "r/OpenSource",
    content: `# r/OpenSource

**Title:** Open-source transcreation engine: platform rules as data, a zero-key Chrome extension, and a quota-aware build pipeline

I kept watching good projects get ignored for a writing problem, not a product problem. The post was accurate, but it opened like a press release and used the same three phrases every launch uses.

TransCreate Copilot is my attempt to separate the two. It is a TypeScript monorepo, MIT licensed, with three parts:

**1. A rules engine (\`@transcreate/core\`)**
Platform rules are data, not prompt vibes: community culture, banned phrases, structure, and red flags for Reddit, X, and Product Hunt. The prompt pipeline renders those rules and validates the model's JSON response. The package is browser-safe, so the extension can bundle it.

**2. A zero-key extension**
Chrome MV3 + WXT + React. It uses Chrome's built-in AI when available, a local Ollama model if you run one, or builds a complete super prompt for ChatGPT/Gemini/Claude/DeepSeek. No account, no server.

**3. A small agent layer**
A quota router for the maintainer's own paid model subscriptions, plus a growth agent that drafts launch copy and classifies feedback with local rules first.

Known limits, plainly:

- Three platforms, not every community. Adding a platform means adding a rule file, but someone has to write it.
- The copy review is only as good as the rules. The model can still flatten a distinctive voice.
- The growth agent's posting connectors are untested against live accounts. \`DRY_RUN=true\` is the default for a reason.

If you maintain a community or a launch-heavy project, what rule would your platform add? That is the contribution that helps most.
`,
  },
  {
    path: "devto-article.md",
    platform: "devto",
    title: "Dev.to article",
    content: `# Dev.to article

**Title:** Translation wasn't the problem: building a transcreation layer for community writing

**Tags:** opensource, typescript, ai, webdev

I write a draft in Chinese, translate it, and then spend forty minutes deleting the parts that sound like a press release. The translation is grammatically fine. It is socially wrong.

That gap is the whole project. TransCreate Copilot is an open-source transcreation toolkit: it takes a native-language draft and reconstructs it for a specific community instead of translating it word for word.

## Why a better translation still fails

Reddit does not reward polished confidence. It rewards a person with a stake in the problem, writing plainly, with the failure included. X rewards a first line that earns the second. Product Hunt rewards makers who sound like makers.

A literal translation preserves grammar and loses all of that. It keeps the announcement and drops the reason anyone would answer.

## Design: rules as data

The core package is a rule registry. Each platform declares:

- community culture
- banned AI and marketing phrases
- structure guidance
- behaviors that attract downvotes or bans

The prompt builder renders those rules verbatim and validates the model response with zod. Adding a platform is a new rule file, not a prompt rewrite.

\`\`\`ts
const rule = getPlatformById("reddit");
renderPlatformContext(rule);
\`\`\`

The package stays browser-safe: no \`node:fs\`, no \`process\`. The Chrome extension bundles it directly.

## Zero-key by default

The extension works without an API key. It tries Chrome's built-in AI, then a local Ollama model, and otherwise assembles a complete prompt you can paste into any chatbot. A custom OpenAI-compatible endpoint remains an advanced option.

That choice is intentional: the tool should be testable before the user creates an account anywhere.

## The maintainer side is quota-aware

The repo also carries a small scheduler for the paid model subscriptions I share with other projects. It routes routine work to the main pool, review to a tight reviewer pool, and falls back to a local static engine when a pool is above its threshold. Snapshot state is local and git-ignored; missing state means safe defaults, never "assume free quota".

This is not a user feature. It is a constraint that keeps the project from eating the quota other work needs.

## What is missing

- The rule library covers Reddit, X, and Product Hunt. Other communities need their own files.
- The model can still flatten a distinctive voice. The rules catch phrases, not personality.
- The growth agent's live posting path is untested against real accounts. Dry run is the default.

If you write for a community that punishes outsider tone, what rule would you add? Concrete phrases and concrete red flags are more useful than a general request for "better localization".
`,
  },
  {
    path: "v2ex.md",
    platform: "v2ex",
    title: "V2EX 分享创造",
    content: `# V2EX 分享创造

**标题：** 做了个把中文草稿改成 Reddit / X 语气的工具，Chrome 扩展不需要 API key

前段时间在 V2EX 和 Reddit 各发了一次同一个项目的介绍。中文版有人回，英文版没什么人理。我以为是内容问题，后来发现开头就不对：英文那版读起来像新闻稿，不像一个做过这个项目的人在说话。

于是做了 TransCreate Copilot。把中文草稿粘进去，选 Reddit、X 或 Product Hunt，它给三个不同角度的英文版本，同时列出删掉了哪些句子、为什么删。

现在有的东西：

- 平台规则库：社区文化、禁用词、结构建议、容易招踩的行为，都写成数据
- Chrome 扩展：不填 API key 也能用。优先用 Chrome 自带 AI，其次本地 Ollama，都没有就生成一段完整 prompt，粘到任意聊天工具里
- 开源，MIT，代码量不大，方便改

现在没有的东西：

- 只覆盖三个平台。其他社区要自己写规则文件
- 模型输出不稳定，规则能拦住套话，拦不住把个人语气写平
- 发布连接器没有在真实账号上跑过，默认 DRY_RUN

我自己做的，没有用户数据，也没有案例可以吹。

如果你常混某个对语气很敏感的社区，你会加哪条规则？最好具体到一句常见的话和它的替代写法。
`,
  },
  {
    path: "xiaohongshu.md",
    platform: "xiaohongshu",
    title: "小红书",
    content: `# 小红书

**标题：** 写英文帖子别再像机翻了｜我做了个小工具

每次把中文草稿翻成英文，语法都对，读起来就是不像真人写的。开头像新闻稿，中间三句话排得整整齐齐，结尾还要来一句"让我们一起"。

所以我做了个小工具，叫 TransCreate Copilot。

它做的事很简单：

1. 粘一段中文草稿
2. 选平台：Reddit / X / Product Hunt
3. 给你三个不同角度的英文版本，还告诉你删了哪些套话

Chrome 扩展不用填 API key。有 Chrome 自带 AI 就用，有本地 Ollama 就用，都没有就生成一段 prompt，复制到任何聊天工具里。

说实话，它现在只覆盖三个平台，模型写出来的东西也不总是稳。规则能拦住"激动地宣布"这种句子，拦不住它把你的语气写平。

我自己做的，开源，没有用户数据可以展示。

你发英文帖最怕哪一句？评论区发我，我把它加进规则里。
`,
  },
  {
    path: "README.md",
    platform: "index",
    title: "v0.1 launch campaign index",
    content: `# v0.1.0 launch campaign

Generated by \`pnpm growth:campaign\` from \`packages/growth-agent/src/campaigns/content.ts\`.

| File | Platform | State |
| --- | --- | --- |
| \`x-thread.md\` | X / Twitter | ready for owner review |
| \`reddit-sideproject.md\` | r/SideProject | ready for owner review |
| \`reddit-opensource.md\` | r/OpenSource | ready for owner review |
| \`devto-article.md\` | Dev.to | ready for owner review |
| \`v2ex.md\` | V2EX 分享创造 | ready for owner review |
| \`xiaohongshu.md\` | 小红书 | ready for owner review |

## Before publishing

- Read each platform's current pinned rules. Subreddit rules override the generic guidance.
- Do not add metrics, user quotes, or testimonials that do not exist.
- Adjust the project link and repository URL to the live repository.
- Run \`./scripts/multi-model-review.sh campaigns\` for the T2 copy review. If it exits 3,
  the local static scan is the review; do not spend Antigravity Pro quota.
- Publish one platform at a time and stay in the thread for replies.

## Facts used

- MIT-licensed TypeScript monorepo.
- Chrome MV3 extension with no API key; Chrome built-in AI, Ollama, or a copyable prompt.
- Rule library for Reddit, X, and Product Hunt.
- Quota-aware maintainer pipeline; not a user-facing claim.

No other numbers are asserted.
`,
  },
];
