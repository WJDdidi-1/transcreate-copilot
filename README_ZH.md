# TransCreate Copilot

**像目标社区的本地人一样写作，而不是像一份翻译。默认不需要任何 API Key。**

TransCreate Copilot 是一个开源的跨语言 / 跨文化 transcreation（创译）工具集。它把母语草稿改写成目标社区里长期成员会写出的自然表达，同时也能解读外语帖子背后的情绪、潜台词和玩梗。

Chrome 扩展开箱即用：**不需要 API Key、不需要账号、不需要 TransCreate 服务器**。它直接在输入框里**原地改写**草稿，不跳标签页、不需要复制粘贴。静默引擎会依次尝试自定义 OpenAI 兼容端点、本机 Ollama、Chrome 内置 AI，最后是首次下载后完全离线的 ONNX 本地模型。

[English](./README.md) | 简体中文

## 要解决的痛点

- **翻译腔。** 语法完全正确，但没有母语者会那样写：生硬的习语、过度正式的连接词、"Firstly / Secondly / Lastly"式罗列，以及把四字词语逐字翻成英文。
- **AI 营销腔。** "Thrilled to announce"、"game-changer"、"seamless integration"、"elevate your workflow"。社区用户一眼就能闻出来，Reddit 会直接把它踩到看不见。
- **不懂社区文化。** 同一篇发布帖，发在 r/SideProject 可能受欢迎，发在 r/programming 会被删，发在 X 上会被调侃。Product Hunt 吃 maker 之间的坦诚，X 吃一个锋利的第一句。只翻译字面意思远远不够，你需要那些没写出来的规则。
- **读不懂潜台词。** 一句看起来友好的外语回复，可能是在阴阳怪气；一个缩写，可能带着身份判断。没有文化解码，你只会回答字面问题，错过真正的对话。

## 仓库内容

| 交付物 | 路径 | 作用 |
| --- | --- | --- |
| 跨文化创译引擎 | `packages/core`（`@transcreate/core`） | 平台规则库、创译与原地改写 Prompt、严格 JSON 校验、Chrome 内置 AI 适配器、Ollama 模型发现，以及 BYOK OpenAI 兼容客户端与结构化容错。纯 TypeScript + zod + vitest，不引入任何 Node-only 模块，可直接打进浏览器扩展。 |
| Agent Skill | `packages/skill/transcreate-social` | 标准 `SKILL.md` + Reddit / X / Product Hunt / 反 AI 腔参考文件，可用于 OpenCode、Claude Code 或任何 Agent Skills 宿主。 |
| Chrome 扩展 | `apps/extension` | Manifest V3，WXT + React + Tailwind。在 Reddit、X、Product Hunt 页面内提供划词 Vibe Check 和创译抽屉。 |
| 配额路由 | `packages/quota-router`（`@transcreate/quota-router`） | 按配额调度模型：OpenCode Go 负责执行，Antigravity Pro 只做评审，ZCode 作为应急池，最后回落到本地静态规则。含快照、只追加的用量日志、CLI 和 `.orca/routing.json`。 |
| 增长代理 | `packages/growth-agent`（`@transcreate/growth-agent`） | 生成首发文案，接入 X / Reddit / Dev.to / GitHub 反馈，本地优先分类意图，写回归用例和 token 节省的修复任务。默认 DRY_RUN。 |
| 工作流 | `.orca/WORKFLOW.md` | 分支 → 静态门禁 → PR → 按配额评审 → squash 合并 → 发布，含三条配额策略和评审预算规则。 |
| 文档 | `README.md`、`README_ZH.md` | 英文与中文说明，互相链接。 |

## 按配额工作的工程循环

付费模型配额是产品约束，不是文档装饰。路由读取 `.orca/quota-state.json`；文件缺失或过期时使用保守的默认值，并把每次决策追加到 `.orca/usage-log.jsonl`。

```sh
pnpm quota:check          # 当前水位、保护状态、T1/T2/T3 推荐路由
pnpm quota:update -- --opencode-5h 62 --opencode-week 40 --opencode-30d 30 \
  --antigravity-5h 25 --antigravity-week 55 --zcode-5h 30 --zcode-week 80
./scripts/multi-model-review.sh campaigns   # 先跑零成本门禁，再决定是否交给评审
```

- **OpenCode Go** 是默认执行池；只有 5h 用量 > 80% 或 30d > 85% 才降级。
- **Antigravity Pro** 只在三个节点评审；5h 或周用量达到 70% 时，非阻塞评审改用本地静态规则。
- **ZCode Max** 周用量达到 75% 即受保护；作为突发备份时，5h 剩余必须 > 40%。

文案与反馈循环：

```sh
pnpm growth:campaign      # 生成 campaigns/v0.1-launch/
pnpm growth:poll          # 默认 DRY_RUN=true
```

只把实际要用的平台填进 `.env`（从 `.env.example` 复制）。`.env` 已被 git 忽略。

## 架构

```
┌─────────────────────────────────────────────────────────────────────┐
│ Chrome MV3 扩展 (apps/extension)                                    │
│                                                                     │
│  Popup / Options ────── chrome.storage.local（配置 + 可选密钥）      │
│        │                                                            │
│  Content script（Shadow DOM，仅 4 个站点）                          │
│    ├─ /tc、//、/tech 等触发词 ──► 原地改写                          │
│    ├─ Alt+T / 微型图标 ────────► 原地改写 + 结果条                   │
│    ├─ 划词浮标 ────────────────► Vibe Check 面板                    │
│    └─ 悬浮抽屉 ────────────────► 创译 + 复制 / 插入                 │
│        │                                                            │
│        └──── chrome.runtime 消息 ────► Background service worker    │
│                                              │ 静默引擎路由          │
│                                              ├─ 1. 自定义 API (BYOK)│
│                                              ├─ 2. Ollama /v1       │
│                                              ├─ 3. Chrome 内置 AI   │
│                                              └─ 4. offscreen ONNX   │
│                                                   本地模型           │
└─────────────────────────────────────────────────────────────────────┘
                              │ 引用
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│ @transcreate/core（纯 TypeScript，无 fs/path/node:*）               │
│                                                                     │
│  platforms/  reddit · x · producthunt · 解析器 · 长度限制            │
│  prompts/    transcreate（3 个版本 + 文化警告 + AI 腔检测）          │
│              rewrite（3 个可直接入框的版本，无分析）                 │
│              vibeCheck（氛围 + 潜台词 + 俚语 + 回复角度）            │
│  client/     Chrome 内置 AI · Ollama 发现 · fetch + 超时             │
│              zod 校验 · 容忍代码围栏/前后废话的 JSON 提取            │
└─────────────────────────────────────────────────────────────────────┘
                              │ 同一套规则
                              ▼
┌─────────────────────────────────────────────────────────────────────┐
│ Agent Skill (packages/skill)                                        │
│  四步流程：意图提取 → 平台潜规则 → 3 个草稿 → 反翻译腔自检          │
└─────────────────────────────────────────────────────────────────────┘
```

## 传统翻译 vs TransCreate

### 1. Reddit 发布帖

**中文原文：**
> 我们非常激动地宣布，经过团队不懈努力，我们的 AI 效率工具终于上线了！它可以无缝集成到你的工作流中，助你提升 10 倍生产力。

**传统翻译：**
> We are very excited to announce that, after our team's unremitting efforts, our AI
> productivity tool is finally launched! It can seamlessly integrate into your workflow, helping
> you improve your productivity by 10x.

**TransCreate（Reddit）：**
> I kept losing about an hour a day to a stupid part of my job: turning messy meeting notes into
> tickets. So I built a small tool that does that one thing. It's live today.
>
> It's free while I figure out whether this is a me problem or a real one. Happy to share what
> didn't work — the first version tried to summarize everything and was useless.
>
> Curious how other people handle the notes-to-tickets gap.

为什么：用具体的个人问题代替发布公告，"10x" 和 "seamless" 被删掉，第一段就说明"是我做的"，结尾是真正的问题而不是 CTA。主动讲失败细节，是 Reddit 上最有效的信任信号。

### 2. X 观点帖

**中文原文：**
> 很多人都在讨论 AI 会不会取代程序员。我认为不会，因为真正的瓶颈不是写代码，而是理解需求。

**传统翻译：**
> Many people are discussing whether AI will replace programmers. I think it will not, because
> the real bottleneck is not writing code, but understanding requirements.

**TransCreate（X）：**
> AI isn't replacing programmers. It's replacing the part of the job we all wish we could skip:
> typing.
>
> The bottleneck was never code. It was figuring out what the customer actually wants.

为什么：缩略形式、一个明确观点、一个钩子，第二行接住第一行。传统翻译是一篇小论文，创译结果才是一条帖子。

### 3. Product Hunt 首条评论

**中文原文：**
> 我们是一个由两人组成的团队，做了一款帮助独立开发者写 Reddit 帖子的工具。希望得到大家的反馈。

**传统翻译：**
> We are a two-person team. We made a tool that helps indie developers write Reddit posts. Hope
> to get everyone's feedback.

**TransCreate（Product Hunt）：**
> We're two people. I write infrastructure code, my co-founder writes copy, and we both hate
> posting on Reddit.
>
> So we built a checker that flags translationese and launch-speak before you hit submit. It's
> rough around the edges — the subreddit rule parser is the part we're least sure about.
>
> Tell us where it gets your community wrong. That's the feedback that actually helps.

为什么：说清楚团队是谁、和这个问题有什么关系，主动承认一个具体短板，并且要的是 Product Hunt maker 真能给出的反馈。

### 4. 解读一条回复

**外语原文：** `ngl the demo slaps but the pricing is kinda mid`

**字面理解：** "老实说 demo 拍得响，但价格有点中间。"

**Vibe Check：**
- **氛围：** 玩笑口吻，真心觉得不错，又有点失望。
- **潜台词：** 对方想喜欢这个产品；卡点是价格，不是产品本身。
- **俚语：** `ngl` = not gonna lie；`slaps` = 很棒；`mid` = 一般般，通常带调侃而不是敌意。
- **回复角度：** "fair — what would make the pricing work for you?"（直接、不防御、邀请对方给出具体答案）。

## 快速开始

环境要求：Node.js 22.12+ 和 pnpm 11+（仓库在 `package.json` 中固定了 pnpm 版本）。

```bash
git clone https://github.com/your-org/transcreate-copilot.git
cd transcreate-copilot
pnpm install
```

开发和测试不需要任何 API Key，所有网络请求都有 mock。

### 验证整个仓库

```bash
pnpm -r typecheck
pnpm -r test
pnpm -r build
```

或者一行跑完验收：

```bash
pnpm -r typecheck && pnpm -r test && pnpm -r build
```

### 构建扩展并在 Chrome 中加载

```bash
pnpm --filter @transcreate/core build
pnpm --filter extension build
```

构建产物在 `apps/extension/.output/chrome-mv3`。

1. 打开 `chrome://extensions`。
2. 打开右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择 `apps/extension/.output/chrome-mv3`。
4. 完成，默认 **No API** 模式无需任何配置。只有想切换引擎、设置母语或 persona 时才需要打开 popup。
5. 打开 Reddit、X 或 Product Hunt：
   - 聚焦任意回复框，输入草稿，在末尾输入 `/tc `（或 `//`、`/casual`、`/tech`、`/story`）。输入框会原地改写，小结果条提供其他版本、切换语气和 **Undo**。
   - 或按 `Alt+T`（macOS 为 `Option+T`），也可以点击输入框右下角的微型 ✦ 图标。
   - 选中外语文本 → 点击 **Decode vibe** 解读社区语境。
   - 点击右下角 **TransCreate** 悬浮按钮（或按 `Alt+Shift+T`）打开完整抽屉：三个版本、文化警告和被拦截的 AI 腔表达。
   - 所有结果都留在当前页面，不会打开 ChatGPT、Gemini、Claude 或 DeepSeek。

带 HMR 的本地开发：

```bash
pnpm dev:extension
```

### 四个静默引擎（严格按此顺序）

路由在后台执行，**绝不会打开标签页**。某一层失败只会变成一条可读提示，并继续回退：

| 优先级 | 引擎 | 配置 | 行为 |
| --- | --- | --- | --- |
| **1** | 自定义 API Key | Base URL、Key、模型 | 最快。任意 OpenAI 兼容端点（OpenAI、OpenRouter、Groq、自建网关）。不弹窗、不跳转。 |
| **2** | 本机 Ollama | 安装 Ollama、`ollama serve`、拉取模型 | 自动探测 `/api/tags`，调用本地 OpenAI 兼容 `/v1/chat/completions`。数据不离开本机。 |
| **3** | Chrome 内置 AI | 支持 `LanguageModel` 的 Chrome 与已下载模型 | 完全在设备端生成，设置页显示可用性。 |
| **4** | 离线 ONNX 模型 | 无需配置；首次使用时下载一次 | 在 **offscreen 文档**中通过 `@huggingface/transformers` 运行 `onnx-community/Qwen2.5-0.5B-Instruct`（优先 WebGPU，否则 WASM），始终使用 4 位权重（WebGPU 用 `q4f16`，WASM 用 `q4`），下载体积约 450 MB。之后从缓存离线运行。 |

结果会标明由哪个引擎生成；如果四层全部失败，输入框保持不变，结果条显示可操作的错误，而不是崩溃。

#### Chrome 内置 AI 要求

- 支持 `LanguageModel`（Prompt API）的 Chrome / Chromium 版本。
- 已下载设备端模型。设置页会显示 `Ready`、`Model not downloaded` 或 `Not available here`；如果显示可下载，打开 `chrome://components` 下载设备端模型。
- 生成在 background service worker 中运行，不在页面的 main world 中运行。

#### 原地改写引擎

支持 `<textarea>`、`<input type="text|search">` 和 `[contenteditable="true"]`。

- **文字触发词：** 在草稿末尾输入 `/tc ` 或 `// `（当前站点规则）、`/casual `/`/tech `/`/story `（语气），然后按空格或 Enter。只有光标在输入框末尾时才匹配；正文中间、转义（`\/tc`）和 URL（`https://`）里的字符会被忽略。所有触发词都能在 **设置 → 快捷键与触发词** 中编辑。
- **快捷键：** 默认 `Alt+T`（macOS 为 `Option+T`），在页面内匹配（不使用 `chrome.commands`），因此能按输入框生效。支持任意 `Alt/Ctrl/⌘ + 按键` 组合，非法组合会显示可读错误。
- **微型触发：** 聚焦输入框时，右下角出现一个很小的 ✦ 图标，点击即开始改写。
- **结果条：** `✓ 已本地化（去 AI 味）`、版本 1/2/3 切换、语气切换和 **撤销**。加载、模型下载进度和错误都显示在结果条里，页面不会跳转。
- **受控编辑器：** 先全选输入框，优先 `execCommand("insertText")`，失败时用 `DataTransfer` 模拟 `ClipboardEvent("paste")`，并始终派发 `beforeinput`/`input`/`change`，让 React、Draft.js、Lexical 更新状态并启用发送按钮。contenteditable 的撤销会恢复完整保存的 `innerHTML`。
- **输出语言：** 自动匹配页面语言（英文页面 → 英文，日文页面 → 日文），也可以在设置中固定覆盖。

#### Ollama 配置

```bash
# 从 https://ollama.com 安装后：
ollama serve
ollama pull llama3.2
```

在设置中选择 **Local Ollama**，保留默认 `http://localhost:11434/v1`，点击 **Detect models**，选择一个模型。Ollama 未运行时 UI 会给出 `ollama serve` 的可读提示，而不是崩溃。

#### 本地离线模型

第四个引擎是可选的，并且完全懒加载。只有 offscreen 文档真正执行改写时才会导入 `@huggingface/transformers`；设置页也可以提前下载。模型权重从 Hugging Face **只下载一次**（默认 `onnx-community/Qwen2.5-0.5B-Instruct`，可通过 0.5B/1.5B 预设一键切换），存入浏览器缓存，之后离线复用。两种后端都强制加载 4 位权重，0.5B 模型仅约 450 MB，避免多 GB 的 fp32 权重导致运行时内存溢出。首次改写会把下载进度（百分比和字节数）实时推送到页面结果条；设置页的“清除缓存”会删除权重并重置正在运行的模型，不影响其他设置。

ONNX Runtime 的 WASM 资源由 `apps/extension/scripts/copy-onnx-assets.mjs` 在构建时复制到 `public/onnx`，offscreen 页面通过 `env.backends.onnx.wasm.wasmPaths` 从扩展包内加载。扩展 CSP 为此加入了 `wasm-unsafe-eval`。如果 WebGPU/WASM 初始化失败，会显示清晰的“本地模型不可用”状态，输入框保持不变，错误显示在结果条里，不会让改写崩溃。

只有自定义 API 引擎需要 Key；Ollama、Chrome 内置 AI 和本地模型都不需要。

### 安装 Agent Skill

OpenCode，项目级：

```bash
mkdir -p .opencode/skills
cp -R packages/skill/transcreate-social .opencode/skills/
```

OpenCode，全局：

```bash
mkdir -p ~/.config/opencode/skills
cp -R packages/skill/transcreate-social ~/.config/opencode/skills/
```

Claude Code，项目级：

```bash
mkdir -p .claude/skills
cp -R packages/skill/transcreate-social .claude/skills/
```

Claude Code，全局：

```bash
mkdir -p ~/.claude/skills
cp -R packages/skill/transcreate-social ~/.claude/skills/
```

重启 agent 会话。Skill 的 description 会告诉 agent 什么时候使用它；也可以直接按名字调用。更多说明见 [packages/skill/README.md](./packages/skill/README.md)。

### 直接使用引擎

```ts
import { callTranscreate, callVibeCheck, resolvePlatform } from "@transcreate/core";

const platform = resolvePlatform("https://www.reddit.com/r/webdev/comments/abc");
if (!platform) throw new Error("Unsupported community");

const result = await callTranscreate(
  { baseUrl: "https://api.openai.com/v1", apiKey: "sk-...", model: "gpt-4o-mini" },
  {
    sourceText: "我们做了一款帮助独立开发者写 Reddit 帖子的工具。",
    sourceLang: "Simplified Chinese",
    targetPlatform: platform.id,
    tone: "casual",
  },
);

if (result.ok) {
  console.log(result.data.variants);
} else {
  console.error(result.error.kind, result.error.message);
}
```

所有调用都返回可判别结果。错误会被归类为 `config`、`invalid_input`、`network`、`timeout`、`http`、`invalid_response`、`invalid_json` 或 `invalid_shape`，调用方永远不会拿到裸的 `JSON.parse` 异常。

用同一套平台规则构建紧凑的原地改写：

```ts
import { callRewrite, buildRewritePrompts } from "@transcreate/core";

const input = {
  sourceText: "我们做了一款帮助独立开发者写 Reddit 帖子的工具。",
  sourceLang: "Simplified Chinese",
  targetPlatform: "reddit" as const,
  tone: "casual" as const,
  targetLang: "English",
};

console.log(buildRewritePrompts(input).user);

const result = await callRewrite(
  { baseUrl: "https://api.openai.com/v1", apiKey: "sk-...", model: "gpt-4o-mini" },
  input,
);
```

其他静默引擎也在同一模块中导出：`checkBrowserAiAvailability`、`rewriteWithBrowserAi`、`transcreateWithBrowserAi`、`listOllamaModels`、`ollamaTagsUrl`。

## 零 Key 优先、隐私与权限

- **默认不需要 Key：** Chrome 内置 AI 和离线 ONNX 模型不需要 Key、账号或项目服务器。自定义 API Key 是可选的高级功能。
- **本地优先：** 在可选的自定义端点之后，路由器优先使用 `localhost` 上的 Ollama，然后是设备端 Chrome AI，最后是已缓存的本地模型。只有用户配置的端点会收到远程请求。
- **存储：** 模型名、语言、persona、快捷键、触发词、输出语言和可选密钥保存在 `chrome.storage.local`。Content script 只能拿到不含密钥的公开配置。
- **网络：** 所有远程 LLM 请求都由 background service worker 发出，页面不会遇到 CORS，密钥也不会暴露给页面脚本。内置 AI 和本地模型在设备端运行；Ollama 请求留在 localhost；只有模型下载会访问 Hugging Face。
- **`host_permissions`：** 仍然保留 `https://*/*`，因为自定义端点（或 HTTPS 的 Ollama 主机）可以是任意用户提供的来源；`http://localhost/*` 和 `http://127.0.0.1/*` 用于默认本地 Ollama。扩展只会请求用户保存的 base URL。Content script 的匹配范围严格限制在 `reddit.com`、`x.com`、`twitter.com`、`producthunt.com`，不会读取或修改其他网站。
- **最小权限：** 仅 `storage`、`activeTab` 和 `offscreen`。没有 `tabs`、没有 `webRequest`、没有剪贴板权限（原地改写使用 DOM 事件和 ClipboardEvent 兜底；复制使用 Clipboard API 与 DOM 兜底）。
- **隐私：** 完整政策见 [PRIVACY.md](./PRIVACY.md)。Chrome 应用商店文案与审核材料见 [docs/store](./docs/store/README.md)。

## 仓库结构

```
transcreate-copilot/
├── apps/
│   └── extension/                  # WXT + React + Tailwind MV3 扩展
│       ├── entrypoints/            # background, content, popup, options
│       ├── components/             # SettingsPage, ContentApp
│       ├── entrypoints/offscreen/  # 本地 ONNX 模型宿主（懒加载）
│       ├── lib/                    # settings、triggers、shortcut、insert、inline controller
│       └── wxt.config.ts
├── packages/
│   ├── core/                       # @transcreate/core
│   │   ├── src/platforms/          # reddit, x, producthunt, 注册表/解析器, 长度限制
│   │   ├── src/prompts/            # transcreate、rewrite、vibeCheck
│   │   ├── src/client/             # JSON、LLM、Ollama、Chrome 内置 AI
│   │   └── tests/                  # 101 个 Vitest 测试
│   └── skill/
│       ├── transcreate-social/     # SKILL.md + references/
│       └── README.md
├── .github/workflows/ci.yml
├── CONTRIBUTING.md
├── LICENSE
├── README.md
└── README_ZH.md
```

## 开发命令

| 命令 | 作用 |
| --- | --- |
| `pnpm -r typecheck` | 对所有包和扩展执行严格 TypeScript 检查。 |
| `pnpm -r test` | 运行核心引擎（平台、Prompt、rewrite、JSON、LLM、Ollama、内置 AI）与扩展（触发词、快捷键、路由、撤销）的 Vitest 测试。 |
| `pnpm -r build` | 构建 core（`dist`）和扩展（`.output/chrome-mv3`）。 |
| `pnpm --filter @transcreate/core test` | 只跑引擎测试。 |
| `pnpm dev:extension` | WXT HMR 开发服务器。 |

CI 在 push 和 pull request 时严格执行 `pnpm -r typecheck && pnpm -r test && pnpm -r build`。

## 设计说明

- **规则是数据。** 每个平台规则都是 zod 校验的对象，Prompt 会原样渲染这些规则。新增社区只需要加规则文件和测试，不需要重写 Prompt。
- **域名解析有防御性。** `www.`、任意子域名、端口、结尾点号以及 `twitter.com` → `x.com` 别名都能命中；`reddit.com.evil.example` 这类仿冒域名不会。
- **JSON 契约校验两次。** Prompt 要求严格形状，zod 再校验解析结果；同时容忍 ```json 代码围栏、前置说明和后置废话。
- **路由器是固定优先级列表。** 自定义 Key → Ollama → 内置 AI → 本地模型。纯函数 `routeSilently` 已单测顺序、不可用引擎、抛错和回退；background 只负责提供各引擎实现。
- **输入框替换优先走框架路径。** `execCommand("insertText")` 保留 React/Draft 状态，粘贴事件和原生 value setter 只是兜底。撤销对输入框保存 value + 选区，对富文本保存完整 `innerHTML`。
- **Shadow DOM 不是可选项。** Reddit 和 X 的全局 CSS 很有侵略性；UI 挂载在 Shadow DOM 中并隔离事件，页面既不能改样式也拦不住交互。

## 已知限制

- 目前只打包 Chrome / Chromium，没有 Firefox 和 Safari 版本。
- **Chrome 内置 AI 与版本和设备相关。** 需要支持 `LanguageModel` API 的 Chrome 构建，并已下载设备端模型。设置页会显示可用性和下载状态；不可用时会自动回退，而不是报错。
- **本地模型是一次性下载。** 首次本地改写会从 Hugging Face 拉取约 1 GB 的量化权重。网络较慢时可能超过 MV3 service worker 的消息窗口；进度条会尽量上报，设置页也可以提前下载。之后模型会被缓存并离线运行。有 WebGPU 时使用 WebGPU，否则 WASM 较慢；1.5B 模型有时只返回一个版本而不是三个。
- **Ollama 必须正在运行。** 扩展会自动扫描 `http://localhost:11434/v1` 并列出模型，但无法替你启动 daemon。远程 Ollama 如果使用明文 `http://`，需要补充对应 host 权限（HTTPS 远程主机可用现有 `https://*/*`）。
- 输出质量取决于用户带来的模型；小模型更容易无法满足严格 JSON。路由器会自动回退，UI 仍保留可读提示和 Retry 按钮。
- 平台规则是通用默认值，不是每个 subreddit 规则的实时镜像。发布前仍应阅读具体社区的 sidebar；Prompt 会在提供社区信息时要求模型尊重它。
- 对高度定制的富文本编辑器，原地替换是 best-effort。扩展会派发 React、Draft.js、Lexical 监听的事件，但完全禁止合成文本插入的站点仍可能需要手动粘贴；抽屉里的复制功能始终可用。
- 仅支持 Chrome：offscreen 文档和 `wasm-unsafe-eval` CSP 都是 MV3 Chrome 的能力。
- 工具优化表达并提示文化风险，但不负责事实核查，也不能验证你的产品是否真的有效。

## 贡献

见 [CONTRIBUTING.md](./CONTRIBUTING.md)。欢迎新增平台规则、改进 Prompt、补充回归测试。请保持 `packages/core` 不引入任何 Node-only 模块。

## 许可证

MIT，见 [LICENSE](./LICENSE)。
