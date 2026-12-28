# TransCreate Copilot

[![npm version](https://img.shields.io/npm/v/transcreate-mcp-server.svg)](https://www.npmjs.com/package/transcreate-mcp-server)
[![CI](https://github.com/WJDdidi-1/transcreate-copilot/actions/workflows/ci.yml/badge.svg)](https://github.com/WJDdidi-1/transcreate-copilot/actions/workflows/ci.yml)

**跨文化改写（transcreation）+ 社区雷区规避 —— 面向独立开发者和创作者的开源 Skill 与 stdio MCP
Server。不调用外部 LLM API，不需要 API Key，没有后端。**

一份在小红书没问题的中文草稿，发到 Reddit 可能被踩，发到 Hacker News 可能被 flag。TransCreate
把原意改写成目标社区老会员真正会写的样子，并在发布前用确定性规则审计一遍。

模型由宿主 Agent 提供。本仓库提供的是跨文化规则、社区 playbook、黑话解码器和审计闭环。

[English](./README.md) | 简体中文

![TransCreate Copilot 终端演示：发布会腔草稿 17/100，改写后 100/100，然后一行 npx 命令接入](docs/demo.gif)

## 第一屏：同一份草稿，三种结果

### Reddit（r/SideProject）

**中文草稿**

> 我们非常激动地宣布，经过团队不懈努力，我们的 AI 效率工具终于上线了！它可以无缝集成到你的工作流中，助你提升 10
> 倍生产力。点击链接了解更多。

**普通翻译 —— 处处踩雷**

> We are thrilled to announce that after our team's unremitting efforts, our AI productivity tool
> is finally launched! It can seamlessly integrate into your workflow, helping you improve your
> productivity by 10x. Click the link to learn more.

问题：`thrilled to announce`、`seamlessly`、`10x`、`click the link` 都是营销/AI
陈词滥调；没有说明是谁做的；没有具体问题、失败经历或信任信号。审计会给出多个 **critical**，`pass:
false`。

**TransCreate 原生版本**

> I kept losing about an hour a day to a stupid part of my job: turning messy meeting notes into
> tickets. So I built a small tool that does that one thing. It's live today.
>
> It's free while I figure out whether this is a me problem or a real one. Happy to share what
> didn't work — the first version tried to summarize everything and was useless.
>
> Curious how other people handle the notes-to-tickets gap.

为什么有效：用具体的个人问题代替公告腔，删掉 `10x` 和 `seamless`，用 "I built" 明示身份，用真问题代替
CTA。失败细节就是信任信号。审计：`100/100, pass`。

### Hacker News（Show HN）

**中文草稿**

> 我们做了一个帮助独立开发者检查发帖质量的工具，希望上 Hacker News 首页。请大家多多支持，点击链接加入等待列表！

**普通翻译 —— 处处踩雷**

> We are excited to launch our revolutionary AI-powered tool on Hacker News! It helps indie
> developers check their posts. Please upvote us and join the waitlist. Click the link to try it!

问题：求 upvote、用 waitlist 把产品挡起来、把 `revolutionary` 和 `AI-powered`
当唯一卖点、没有使用 `Show HN:` 格式。HN 会把它当广告；审计把 `hackernews.signup-wall` 和
`platform.upvote-ask` 标为 **critical**。

**TransCreate 原生版本**

> Show HN: TransCreate – a deterministic linter for launch copy
>
> I got tired of watching good projects die on a bad first paragraph, so I wrote a rules engine
> that checks a draft for translationese and community-specific hard-sell patterns. It runs
> locally, needs no API key, and returns a score plus the exact lines to fix.
>
> The limitation: the rules are opinionated and English-centric. A native speaker can still find a
> phrasing the linter misses.
>
> Source and a CLI/MCP build are in the repo. Happy to explain the rule design or take a
> counterexample.

为什么有效：标题直白，链接可用，主动说一个限制，不求 upvote，不用 waitlist，不堆形容词。审计：`pass:
true`。

## 仓库内容

仓库有**两个核心产品**；其余组件要么为它们服务，要么只是历史资料。

| 交付物 | 路径 | 作用 |
| --- | --- | --- |
| **MCP Server（核心产品）** | `packages/mcp-server`（`transcreate-mcp-server`） | 四个确定性 stdio 工具：`audit_social_post`、`get_platform_playbook`、`decode_thread_vibe`、`manage_creator_persona`。覆盖 QA、playbook、vibe 解码和 persona，不调用外部 LLM API。支持 npx 或本地构建。 |
| **Agent Skill（核心产品）** | `packages/skill/transcreate-social` | `SKILL.md` + 各平台 reference。两遍写作流程：生成 → 审计 → 修复 → 复审。 |
| 规则引擎（共享库） | `packages/core`（`@transcreate/core`） | Reddit、X、Hacker News、Product Hunt、Dev.to 的平台规则数据；共享反 AI 黑名单；改写/vibe check 提示词；严格 JSON 校验。纯 TypeScript + zod。发布时会打进 MCP Server。 |
| 可选内部自动化 | `packages/quota-router`（`@transcreate/quota-router`） | 按额度在多个模型供应商之间路由。仅维护者工具，日常使用不需要。 |
| 可选内部自动化 | `packages/growth-agent`（`@transcreate/growth-agent`） | 发布文案生成和反馈循环。仅维护者工具，日常使用不需要。 |
| 安装脚本 | `scripts/install-skill.sh` | 幂等、安全地把 Skill 软链到 `~/.claude/skills` 和 `~/.config/opencode/skills`。 |
| 历史归档 | `archive/extension` | 已归档的 Chrome MV3 扩展。只作历史保留，不在 workspace 中，不构建、不测试。 |

`quota-router` 和 `growth-agent` 是可选内部自动化组件；使用 MCP Server 或 Skill 都不需要安装它们。
`pnpm -r build` 仍会构建它们，以保证维护者脚本可用。

对外草稿在 Orca 的 Antigravity Chat 标签页里由 Gemini 4 Hydrogen 生成，调用标识为
`antigravity/gemini-4-hydrogen`（`model=gemini-4-hydrogen`），并结合 `transcreate-social`
Skill、`get_platform_playbook` 和 `manage_creator_persona`。草稿必须通过 `audit_social_post`，
达到 **score >= 85 且 `pass: true`**，之后 `growth-agent` 才能发布或回复。当 Antigravity Gemini
的 5h 或 weekly 窗口达到 70% 阈值时，回退到 OpenCode 里唯一的 Gemini `opencode-go/gemini-4-argon`；
两者都达到阈值时，再回退到本地静态规则。`pnpm quota:check` 会打印当前的 `post_drafting` 路由。
`pnpm growth:status` 会报告各连接器的配置与连通性，且不会打印任何密钥值。

## 快速开始

要求：Node.js 22.12+，pnpm 11+（版本固定在 `package.json`）。

```sh
git clone https://github.com/WJDdidi-1/transcreate-copilot.git
cd transcreate-copilot
pnpm install
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

安装 Skill 到 Claude Code 和 OpenCode：

```sh
./scripts/install-skill.sh
# 只预览、不写入：
./scripts/install-skill.sh --dry-run
```

脚本会创建 `~/.claude/skills/transcreate-social` 和
`~/.config/opencode/skills/transcreate-social` 两个软链，指向当前仓库。可以重复执行；如果目标位置
已有真实目录，会先移动到 `transcreate-social.backup.<timestamp>`，不会直接删除。

## 运行 MCP Server

### 方式 A：npx 一行命令（推荐）

零配置路径。不用 clone、不用构建、不需要 Key。`npx -y transcreate-mcp-server` 会直接从 npm
获取已发布的包并启动 stdio server。

**Claude Code**

```sh
claude mcp add transcreate -- npx -y transcreate-mcp-server
```

或把 [`examples/mcp/claude-code-npx.json`](./examples/mcp/claude-code-npx.json) 里的
`mcpServers` 块复制到 `.mcp.json`。

**OpenCode**（`~/.config/opencode/opencode.json`）

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "transcreate": {
      "type": "local",
      "command": ["npx", "-y", "transcreate-mcp-server"],
      "enabled": true
    }
  }
}
```

**Cursor**（`.cursor/mcp.json`）

```json
{
  "mcpServers": {
    "transcreate": {
      "command": "npx",
      "args": ["-y", "transcreate-mcp-server"]
    }
  }
}
```

**Smithery**

仓库根目录提供 `smithery.yaml`，直接启动已发布的 npm 包，不需要 clone 或构建。它声明 stdio
传输和空配置 schema：

```yaml
startCommand:
  type: stdio
  configSchema: { type: object, properties: {} }
  commandFunction: |-
    (config) => ({ command: 'npx', args: ['-y', 'transcreate-mcp-server'] })
```

### 方式 B：本地源码构建

开发时或希望运行自己的构建产物时使用。直接运行 `dist/bin.js`。

```sh
pnpm install
pnpm --filter transcreate-mcp-server build
node packages/mcp-server/dist/bin.js   # 通过 stdio 讲 MCP
```

**Claude Code**

```sh
claude mcp add transcreate -- node "$PWD/packages/mcp-server/dist/bin.js"
```

或把 [`examples/mcp/claude-code.json`](./examples/mcp/claude-code.json) 里的 `mcpServers` 块复制到
`.mcp.json`。

**OpenCode**（`~/.config/opencode/opencode.json`）

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "transcreate": {
      "type": "local",
      "command": ["node", "/absolute/path/to/transcreate-copilot/packages/mcp-server/dist/bin.js"],
      "enabled": true
    }
  }
}
```

**Cursor**（`.cursor/mcp.json`）

```json
{
  "mcpServers": {
    "transcreate": {
      "command": "node",
      "args": ["/absolute/path/to/transcreate-copilot/packages/mcp-server/dist/bin.js"]
    }
  }
}
```

更多见 [`examples/mcp/README.md`](./examples/mcp/README.md)。

## 两遍循环

Skill 把审计设为强制步骤：

```
读取 persona + playbook
        │
        ▼
    生成草稿
        │
        ▼
 audit_social_post ──► 有 critical？ ──► 围绕事实重写句子
        │                              │
        │ pass 且 score >= 80          │
        ▼                              └── 重新审计
     交付
```

- **第一遍：** 生成一到三个真正不同的版本。
- **第二遍：** 对最终文本调用 `audit_social_post`。修掉所有 critical，再审计，直到 `pass: true`
  且分数 80+。交付时附上最后一次审计摘要和仍然保留的 warning 及原因。

只要存在任意 **critical**，`pass` 就是 `false`，与分数无关。分数阈值是 60：没有 critical 但低于
60 仍然不通过。critical 扣 20 分，warning 扣 6 分，info 扣 0 分；再加两项小幅修正：具体度（数字、
技术名词、动作动词减去空泛措辞，−14…+6）和句式变化（句长分布与不同开头，−6…+4），最后夹到
0–100。干净但空泛的稿子大约 80–92 分；密度高、具体且没有问题的稿子 95–100 分。双引号、行内代码
和 Markdown 引用块里的陈词滥调与翻译腔句式属于引用示例：以 `info` 返回并带 `quoted: true`，不扣分。

## MCP 工具契约

四个工具全部确定性、本地执行，不调用任何外部模型或 API。

### 1. `audit_social_post`

输入：

```json
{ "text": "We are thrilled to announce our notes-to-tickets tool.", "platform": "reddit" }
```

输出结构：

```json
{
  "score": 84,
  "pass": false,
  "issues": [
    {
      "ruleId": "ai-cliche",
      "severity": "critical",
      "message": "AI/marketing cliché: “thrilled to announce”.",
      "excerpt": "We are thrilled to announce our notes-to-tickets tool.",
      "index": 7,
      "suggestion": "Delete the announcement. Open with the concrete problem, the result, or the thing you shipped.",
      "attribution": {
        "ruleId": "ai-cliche",
        "kind": "house-style",
        "sourceTitle": "TransCreate rulebook: AI cliches",
        "sourceUrl": "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md#house-style-ai-cliches",
        "checkedAt": "2026-12-19",
        "ruleVersion": "0.2.4"
      }
    }
  ],
  "summary": "Reddit: 84/100, fail. 1 critical, 0 warnings, 0 info. 1 critical issue must be fixed.",
  "rulebook": {
    "version": "0.2.4",
    "reviewedAt": "2026-12-19",
    "docUrl": "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md"
  }
}
```

平台：`reddit | x | hackernews | producthunt | devto`。检查：AI/营销陈词滥调（复用 core
黑名单并扩展）、中英翻译腔、被动语态密度、形容词堆叠、链接密度和链接开头、销售词比例、hashtag
刷屏、emoji 密度、全大写、求 upvote、互动诱饵，以及平台专属规则（Reddit 身份/推广、HN Show HN
格式和注册墙、X hashtag 墙/滥 @、Product Hunt vote pod/AI wrapper、Dev.to 披露/标题党/求关注）。

每条 issue 都带 `attribution`，让审阅者区分平台明文要求与 TransCreate 自定文风规则并核对依据：
`kind` 为 `platform-requirement`（附该平台官方指南 URL）或 `house-style`（链接到
[`docs/rulebook.md`](docs/rulebook.md) 对应小节），同时带 `checkedAt` 和交付该规则的
`ruleVersion`。结果还返回 `rulebook` 版本；`get_platform_playbook` 的共享 `ruleConstraints`
也带同样的归因。注册表位于 `packages/mcp-server/src/data/rule-attribution.ts`。

### 2. `get_platform_playbook`

输入：

```json
{ "platform": "hackernews", "postType": "launch" }
```

输出结构：

```json
{
  "platform": "hackernews",
  "platformName": "Hacker News",
  "postType": "launch",
  "narrativeStructure": ["Title: Show HN + name + one literal sentence…", "…"],
  "formattingRhythm": ["Plain text. No markdown headings, bold, emoji…", "…"],
  "communityTaboos": ["A Show HN that is a landing page, waitlist, or signup wall…", "…"],
  "ruleConstraints": [
    {
      "ruleId": "hn-show-title-length",
      "section": "formattingRhythm",
      "text": "Show HN title: … 80 characters maximum.",
      "attribution": {
        "ruleId": "hn-show-title-length",
        "kind": "house-style",
        "sourceTitle": "TransCreate rulebook: working thresholds",
        "sourceUrl": "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md#house-style-working-thresholds",
        "checkedAt": "2026-12-19",
        "ruleVersion": "0.2.4"
      }
    },
    {
      "ruleId": "hn-show-title-hype",
      "section": "communityTaboos",
      "text": "No marketing adjectives in a Show HN title…",
      "attribution": {
        "ruleId": "hn-show-title-hype",
        "kind": "house-style",
        "sourceTitle": "TransCreate rulebook: tone and formatting",
        "sourceUrl": "https://github.com/WJDdidi-1/transcreate-copilot/blob/main/docs/rulebook.md#house-style-tone-and-formatting",
        "checkedAt": "2026-12-19",
        "ruleVersion": "0.2.4"
      }
    }
  ],
  "hooks": ["Show HN: I built a deterministic linter for launch copy", "…exactly five…"],
  "notes": ["Community-specific rules override this playbook…", "…"]
}
```

`postType`：`launch | build_in_public | ask_feedback | reply`。永远返回正好 5 个 hook。

### 3. `decode_thread_vibe`

输入：

```json
{ "foreignText": "OP is right. ELI5? IMO this is a mid take. /s", "platform": "reddit" }
```

输出结构：

```json
{
  "platform": "reddit",
  "platformName": "Reddit",
  "vibe": "Defensive, mocking, or combative…",
  "vibeSignals": ["Sarcasm marker(s): /s…", "…"],
  "subtext": "The writer is arguing with a position…",
  "subtextSignals": ["Hedging (“imo”) may be politeness…", "…"],
  "slang": [{ "term": "ELI5", "meaning": "explain like I'm five", "nuance": "…", "kind": "abbreviation", "occurrences": 1 }],
  "sarcasm": [{ "marker": "/s", "reading": "…", "caution": "…" }],
  "objections": [{ "id": "prompt-wrapper", "quote": "…", "premise": "the product is only a prompt or API wrapper…", "replyHint": "Name the deterministic mechanism…" }],
  "culturalCues": ["Reddit: …", "…"],
  "replyAngles": [{ "label": "Answer the technical objection first", "stance": "low-risk", "text": "…", "whyItWorks": "…", "fillIn": "…" }],
  "cautions": ["The dictionary gives the usual meaning, not this thread's meaning…", "…"],
  "framework": ["Vibe: …", "Subtext: …", "Slang: …", "Cultural cues: …", "Reply angles: …", "Cautions: …"]
}
```

词典覆盖 HN、Reddit、X、Product Hunt、Dev.to 和常见中文论坛黑话，以及反讽标记。文本挑战产品前提时
（prompt wrapper、没有需求、重复造轮子、没有护城河），技术质疑会以 `{ id, quote, premise,
replyHint }` 返回，第一条回复角度先回答第一个质疑。`vibeSignals` 保持互斥：一旦命中反讽或强调
标记，就不再输出“没有明显语气”的兜底句。它返回的是分析脚手架和检测到的信号，最终判断由宿主 Agent
或人来补全。

### 4. `manage_creator_persona`

输入是 discriminated union：

```json
{ "operation": "get" }
{ "operation": "set", "persona": { "productBackground": "…", "techStack": ["TypeScript"], "audience": "…", "voice": { "tone": "…", "sentenceLength": "short", "humor": "…", "do": [], "avoid": [] }, "hardConstraints": ["never fabricate facts"], "links": { "website": "", "github": "", "x": "" } } }
{ "operation": "merge", "patch": { "audience": "indie developers", "voice": { "tone": "warm but plain" } } }
```

输出：

```json
{
  "operation": "merge",
  "path": "/Users/you/.transcreate/persona.json",
  "created": false,
  "persona": { "productBackground": "…", "hardConstraints": ["never fabricate facts"], "…": "…" }
}
```

文件位置 `~/.transcreate/persona.json`。用 `TRANSCREATE_HOME` 可以覆盖目录（测试必须使用它，绝不能碰真实
home）。写入是原子的（临时文件 + rename），文件权限 `0600`，目录 `0700`；符号链接和损坏的 JSON
会被拒绝，而不是跟随或覆盖；硬约束 "never fabricate facts" 无法被删除。

## 平台覆盖

| 平台 | 审计 | Playbook | Vibe 解码 | 原生格式 |
| --- | --- | --- | --- | --- |
| Reddit | 是 | 是 | 是 | 短段落、先披露身份、链接放最后 |
| Hacker News | 是 | 是 | 是 | 纯文本、Show HN、可用链接、不求票 |
| X | 是 | 是 | 是 | 钩子首行、一个观点、0–2 个 tag |
| Product Hunt | 是 | 是 | 是 | 一句话 tagline、maker 首评、demo |
| Dev.to | 是 | 是 | 是 | 教程、代码块、tag、canonical URL |

## 架构

```
Claude Code / OpenCode / Cursor
        │
        ├── Skill: packages/skill/transcreate-social（Markdown + references）
        │
        └── MCP stdio: packages/mcp-server（transcreate-mcp-server）
                │
                ├── audit_social_post
                ├── get_platform_playbook
                ├── decode_thread_vibe
                └── manage_creator_persona
                        │
                        ▼
                packages/core（@transcreate/core）
                平台规则 · 黑名单 · 提示词契约 · 校验
```

没有网络请求，没有 Key，没有遥测。唯一的本地状态是可选的人格文件。发布到 npm 的 MCP Server 已内置
`@transcreate/core`，一个 npx 包即可运行。`quota-router` 和 `growth-agent` 不在这个运行时里，它们是
可选的维护者内部自动化组件。

## 开发

```sh
pnpm -r typecheck   # core 和 mcp-server 的严格 TypeScript
pnpm -r test        # Vitest：core + MCP 工具 + server transport
pnpm -r build       # 先 core dist，再 mcp-server dist 和 bin
```

测试覆盖：正常路径、非法/缺失输入、空文本/纯标点/超长文本、所有平台边界、已知烂文案失败、干净文案通过、
persona get/set/merge、原子写入、文件权限、符号链接和损坏 JSON 安全，以及真实的内存 MCP client/server
往返。当前共 **332 个测试**（core 123、MCP server 82、quota router 46、growth agent 81；Skill 只有
Markdown，无运行时测试）。`node scripts/docs-truth.mjs` 会重新统计这些数字，数字漂移时 CI 直接失败。

## 为什么归档扩展

旧 Chrome MV3 扩展位于 [`archive/extension`](./archive/extension/README.md)。它依赖 WXT/React，还打包
ONNX runtime 和本地 transformer 模型，构建体积约 43 MB，且在不同宿主编辑器里的 UX 很脆弱。真正有价值的一直
是规则和工作流，而不是再塞一个端侧模型。当前项目是 Skill + MCP Server。扩展源码只作历史保留，不安装、不
typecheck、不测试、不构建。

## 发布清单

- [x] Node 22 和 Node 24 上 `pnpm -r typecheck && pnpm -r test && pnpm -r build` 全绿（CI 两个版本都跑；
      Node 24 的 job 于 2026-12-14 加入）。
- [x] 打 `v0.2.3` tag，发布说明中明确扩展已归档。
- [ ] 在干净机器上验证 `npx -y transcreate-mcp-server` 以及 OpenCode/Cursor 配置。
- [x] 录一个 30 秒 demo：发布会腔草稿 → 审计失败 → 原生改写 → 审计通过。
- [x] 加 GitHub topics：`mcp`、`model-context-protocol`、`agent-skill`、`transcreation`、
      `reddit`、`hacker-news`、`developer-marketing`。
- [x] 把 `transcreate-mcp-server@0.2.3` 发布到 npm（`pnpm publish`；`prepublishOnly` 会重新构建，
      `npm pack` 已做过冒烟测试），并确认 npx 握手。
- [x] 发布 `transcreate-mcp-server@0.2.4`、打 `v0.2.4` tag，并创建 GitHub release（包含规则来源
      标注和引用翻译腔豁免）。
- [ ] 添加 issue 模板和一个 `good first issue`（新增平台规则）。
- [ ] 用这个工具审计本仓库自己的发布文案，并公开审计结果。
- [ ] 先运行 `pnpm growth:campaign`，再用新定位和审计分数更新 `campaigns/v0.2-launch/` 里的 Show HN
      和 Reddit 版本并发布。
- [x] 加 Node 22/24 CI matrix，保持 `--frozen-lockfile`。

## License

MIT。见 [CONTRIBUTING.md](./CONTRIBUTING.md)、[PRIVACY.md](./PRIVACY.md) 和 [SECURITY.md](./SECURITY.md)。
