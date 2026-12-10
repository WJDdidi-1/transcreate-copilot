import type { CampaignFile } from "../types.js";

/**
 * v0.2.0 launch copy: the Skill + MCP server refocus.
 *
 * Ground rules:
 * - no invented metrics, users, revenue, or testimonials;
 * - disclose that the author built it;
 * - state at least one real limitation per platform;
 * - end with one specific question;
 * - run `audit_social_post` on every draft before publishing.
 */
export const LAUNCH_FILES: readonly CampaignFile[] = [
  {
    path: "x-thread.md",
    platform: "x",
    title: "X / Twitter thread",
    content: `# X thread — v0.2.0

Post 1:
I write Chinese drafts, then spend an hour making them sound like a person wrote them in English. So I built a small tool for the annoying part.

Post 2:
TransCreate is now two things: an Agent Skill and a local MCP server. It rewrites for a specific community — Reddit, Hacker News, X, Product Hunt, Dev.to — and audits the result before you post.

Post 3:
The audit is deterministic. It checks AI clichés, Chinese-English translationese, link density, salesy wording, hashtag spam, and platform rules like Show HN signup walls. No external LLM API. Your agent supplies the model.

Post 4:
The loop is generate -> audit -> fix -> re-audit. A critical issue means fail, even at a high score. The rules are opinionated and English-centric; a native speaker can still find phrasing they miss.

Post 5:
It's open source, MIT, and early. The rules are the part I trust. The model output is the part I trust least. If it flattens your voice, that's a bug.

Post 6:
Try it on one post you're nervous about. Which sentence still sounds translated? I'll turn the worst ones into rules.
`,
  },
  {
    path: "reddit-sideproject.md",
    platform: "reddit",
    title: "r/SideProject",
    content: `# r/SideProject

**Title:** I turned my Chrome extension into a Skill + local MCP server for launch-copy audits

I write in Chinese and publish in English. Translation was never the hard part. The hard part was the 40 minutes I spent removing the parts that sound like a press release.

I shipped a Chrome extension first. It worked, but it was heavy: an ONNX runtime and a local model, about 43 MB, and a fragile in-page editor. So I archived it and kept the part that mattered: the rules.

What it is now:

- a rules engine with platform data for Reddit, Hacker News, X, Product Hunt, and Dev.to
- a stdio MCP server with four tools: audit a post, get a platform playbook, decode a thread's vibe, manage a creator persona
- an Agent Skill that forces a generate -> audit -> fix -> re-audit loop

No external LLM API and no key. Your agent supplies the model; the server only applies deterministic rules. Reddit link drops, Show HN signup walls, X hashtag walls, and announcement-speak are all caught by rules, not by a model guess.

What it isn't:

- the rule engine is opinionated and English-centric. A native speaker can still find phrasing it misses
- it doesn't guarantee a subreddit will accept the post. r/SideProject and r/programming are different countries; read the pinned rules
- the MCP server is not on npm yet; you run it from the built bin

I'm the person who built it. No launch metrics and no testimonials, because there aren't any yet.

If you have a launch post you're nervous about, run the audit and tell me which rule is wrong. Which sentence still gets removed when it shouldn't?
`,
  },
  {
    path: "reddit-opensource.md",
    platform: "reddit",
    title: "r/OpenSource",
    content: `# r/OpenSource

**Title:** Open-source transcreation rules: a stdio MCP server with no external LLM calls

I kept watching good projects get ignored for a writing problem, not a product problem. The post was accurate, but it opened like a press release and used the same three phrases every launch uses.

TransCreate Copilot is my attempt to separate the writing problem from the product. It is a TypeScript monorepo, MIT licensed, with three active parts:

**1. A rules engine (@transcreate/core)**

Platform rules are data: community culture, banned phrases, structure, and red flags for Reddit, Hacker News, X, Product Hunt, and Dev.to. The prompt pipeline renders those rules and validates the model's JSON response with zod.

**2. A stdio MCP server (@transcreate/mcp-server)**

Four tools on the official @modelcontextprotocol/sdk: audit_social_post, get_platform_playbook, decode_thread_vibe, and manage_creator_persona. It calls no external LLM API. The host agent supplies the model; the server is deterministic and local.

The audit is the useful part. It checks clichés, Chinese-English translationese, passive voice, adjective stacking, link density, salesy wording, hashtags, and platform-specific lines like Show HN signup walls. Output is a 0-100 score, pass/fail, and every issue with a suggested fix.

**3. An Agent Skill**

The Skill documents a two-pass loop: generate, call the audit, fix, re-audit. A critical issue means fail, even at a high score.

Known limits, plainly:

- Five platforms, not every community. Adding one means adding rules and tests.
- The rules are opinionated and English-centric. A native speaker can still find phrasing the linter misses.
- The MCP server is not published to npm yet.

The Chrome extension is archived in the repo. It was heavy and fragile; the rules were the valuable part.

If you maintain a community or a launch-heavy project, what rule would your platform add? Concrete phrases and concrete red flags are more useful than a general request for better localization.
`,
  },
  {
    path: "devto-article.md",
    platform: "devto",
    title: "Dev.to article",
    content: `# Dev.to article

**Title:** How I rebuilt a Chrome extension as a deterministic MCP server

**Tags:** mcp, typescript, opensource, webdev

I shipped a Chrome MV3 extension with an in-page editor and an on-device ONNX model. It worked. It was also about 43 MB, depended on WXT and React, and broke whenever a host editor changed its DOM. So I archived it.

The useful part was never the browser bundle. It was the rule set: what makes a launch post sound like a press release, and what each community punishes. I rebuilt that part as a stdio MCP server.

## What the server does

Four tools, all local and deterministic:

- \`audit_social_post\`: score a draft, return every issue with a fix
- \`get_platform_playbook\`: narrative structure, rhythm, taboos, five hooks
- \`decode_thread_vibe\`: slang, sarcasm, subtext, reply angles
- \`manage_creator_persona\`: a local JSON persona with an unremovable "never fabricate facts" constraint

No external LLM API. The host agent supplies the model; the server only applies rules.

## The audit is the interesting part

The audit combines three layers:

1. A shared blacklist from \`@transcreate/core\`, extended with extra phrases.
2. Translationese rules: paired connectors, essay enumeration, agentless passive, fast-paced-world openers, effort framing.
3. Platform hard-sell rules: Reddit link density, X hashtag walls, HN Show HN signup walls, Product Hunt vote pods, Dev.to undisclosed affiliate links.

It returns a score from 0 to 100. Critical issues cost 30 points and always fail the draft, even if the score is high. Warnings cost 8, info costs 2. Pass requires no critical issues and a score of at least 60.

\`\`\`ts
const result = auditSocialPost({ text: draft, platform: "hackernews" });
if (!result.pass) {
  // fix result.issues where severity === "critical", then audit again
}
\`\`\`

## Wiring it into an agent

The server is a normal MCP stdio process. Claude Code, OpenCode, and Cursor can launch it with \`node dist/bin.js\`. The Skill sits next to it as Markdown and tells the agent to use the audit loop.

The skill does not call a model by itself. It relies on the host's existing model for generation and on the local server for verification.

## What is missing

- The rules cover five platforms, not every community.
- The dictionary detects known slang and sarcasm markers; it does not understand arbitrary context.
- The server is not on npm yet; run it from the repository.
- The archived extension is unsupported.

If you have a launch post that keeps getting removed, what rule would you add? A concrete phrase and its replacement is more useful than "write better".
`,
  },
  {
    path: "v2ex.md",
    platform: "v2ex",
    title: "V2EX 分享创造",
    content: `# V2EX 分享创造

**标题：** 把 Chrome 扩展重构成 Skill + 本地 MCP Server，做发帖前的确定性审计

之前做了个 Chrome 扩展，帮我把中文草稿改成 Reddit / X 的口气。能用，但太重：ONNX runtime 加本地模型，打包 43 MB，页面编辑器一改 DOM 就可能坏。最后把扩展归档了，留下真正有用的部分：规则。

现在这个项目是三个东西：

- 规则引擎：Reddit、Hacker News、X、Product Hunt、Dev.to 的平台规则写成数据
- stdio MCP Server：四个工具，审计帖子、取平台 playbook、解码帖子情绪、管理创作者 persona
- Agent Skill：强制 生成 -> 审计 -> 修复 -> 复审

不调用任何外部 LLM API，也不需要 key。模型由你用 Claude Code / OpenCode / Cursor 自带的；MCP Server 只跑确定性规则。Reddit 的链接密度、Show HN 的注册墙、X 的 hashtag 刷屏、发布会腔，都是规则拦下来的，不靠模型猜。

现在没有的东西：

- 只覆盖五个平台。其他社区要自己加规则和测试
- 规则偏英文语境。母语者仍可能找到漏掉的表达
- MCP Server 还没发 npm，只能从仓库构建后运行

扩展源码在 archive/extension 里，只作历史保留。

如果你有一篇一直发不出去的帖子，跑一下审计，告诉我哪条规则不对。你会给这个社区加哪条规则？
`,
  },
  {
    path: "xiaohongshu.md",
    platform: "xiaohongshu",
    title: "小红书",
    content: `# 小红书

**标题：** 写英文帖子别再像机翻了｜我把扩展重构成了本地 MCP 工具

每次把中文草稿翻成英文，语法都对，读起来就是不像真人写的。开头像新闻稿，中间三句话排得整整齐齐，结尾还要来一句"让我们一起"。

之前做了个 Chrome 扩展，能改，但太重了，打包 43 MB，还容易坏。后来把扩展归档，只留下规则，做成 Skill + 本地 MCP Server。

现在它做四件事：

1. 审计帖子：给 0-100 分，列出每条问题和改法
2. 给平台 playbook：结构、节奏、禁忌、5 个钩子
3. 解码帖子情绪：黑话、反讽、潜台词、回复角度
4. 管理创作者 persona：产品背景、技术栈、语气，硬约束"不许编事实"

不调用外部 LLM API，不需要 key。模型用你 Claude Code / OpenCode / Cursor 自带的，MCP Server 只跑规则。

说实话，它只覆盖五个平台，规则也偏英文语境。母语者仍可能找到它漏掉的表达。

我自己做的，开源，没有用户数据可以展示。

你发英文帖最怕哪一句？评论区发我，我把它加进规则里。
`,
  },
  {
    path: "README.md",
    platform: "index",
    title: "v0.2 launch campaign index",
    content: `# v0.2.0 launch campaign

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
- Run every draft through \`audit_social_post\` and fix all critical issues before posting.
- Do not add metrics, user quotes, or testimonials that do not exist.
- Adjust the project link and repository URL to the live repository.
- Run \`./scripts/multi-model-review.sh campaigns\` for the T2 copy review. If it exits 3,
  the local static scan is the review; do not spend Antigravity Pro quota.
- Publish one platform at a time and stay in the thread for replies.

## Facts used

- MIT-licensed TypeScript monorepo.
- Agent Skill + stdio MCP server; no external LLM API and no key.
- Four MCP tools; five platforms (Reddit, Hacker News, X, Product Hunt, Dev.to).
- Chrome extension archived; not part of the workspace.
- Quota-aware maintainer pipeline; not a user-facing claim.

No other numbers are asserted.
`,
  },
];
