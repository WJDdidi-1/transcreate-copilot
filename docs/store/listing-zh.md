> **ARCHIVED:** this file describes the retired Chrome extension in `archive/extension`. It is historical material, not the active Skill/MCP server deliverable.

# Chrome 应用商店商品页 — 简体中文

## 商品名称

TransCreate Copilot

## 简短说明（64 个字符）

把母语草稿改写成 Reddit、X、Product Hunt 上像本地人写的帖子，读懂外语帖的潜台词，默认无需 API Key。

## 详细说明

**像目标社区的本地人一样写作，而不是像一份翻译。默认不需要 API Key。**

TransCreate Copilot 是一个开源的跨语言、跨文化写作助手。把母语草稿粘进来，选好语气，它会按你真正要发布的平台重写三个版本；选中一段外语帖子，它还能拆解语气、潜台词、俚语和可用的回复角度。

它专门针对最容易暴露“翻译腔”的地方：Reddit、X 和 Product Hunt。

### 它能做什么

- **三个版本，不是一份直译。** 保留你的原意，但重写开场、结构、正式程度，以及哪些内容应该删掉。
- **文化风险提醒。** 在发布前标出可能被读成硬广、发布公告或不合语气的句子。
- **AI 腔检测。** 标出 "thrilled to announce"、"game-changer"、"seamless" 这类一眼就像 AI 生成的表达。
- **语感检查（Vibe Check）。** 在支持的站点选中文字，点 **Read the vibe**，查看语气、潜台词、俚语解释和回复角度。
- **母语与 persona。** 保存母语和一段简短自我介绍，让输出更像你本人，而不是通用助手。
- **原地改写。** 在草稿末尾输入 `/tc`（或 `/tech`、`/casual`、`/story`）再按空格，或按 `Alt+T` / `Option+T`。输入框原地改写，并提供版本切换、语气切换和撤销。
- **键盘操作。** 用 `Alt+Shift+T` 或页面右下角的浮动按钮打开完整抽屉。

### 默认零 Key

不需要账号、订阅或 API Key 就能开始：

1. **自定义 OpenAI 兼容 API** — 可选 BYOK。填写 base URL、模型和 Key，可接 OpenAI、OpenRouter、Groq、自建网关或其他兼容端点。
2. **本地 Ollama** — 可选。连接你自己在 `localhost` 上运行的 Ollama 和已安装的模型。
3. **Chrome 内置 AI** — 当你的 Chrome 版本和设备支持端侧模型时，生成在本地完成，扩展不发起网络请求。
4. **离线本地模型** — 首次使用时下载一次小型 ONNX 模型，之后完全在设备上运行，无需网络和 Key。

扩展会在后台按顺序尝试这些引擎，某个不可用时自动回退，不会因为没填 Key 就卡住。它绝不会为了生成而打开 ChatGPT、Gemini、Claude、DeepSeek 或其他标签页。

### 隐私设计

- 没有 TransCreate 账号，也没有 TransCreate 服务器。
- 没有统计、跟踪、广告，也不出售数据。
- 设置只保存在你设备上的 `chrome.storage.local`。可选 API Key 只用于请求你填写的端点。
- 只有你主动触发操作（触发词、快捷键、微型图标、Vibe Check 或抽屉）时，页面文字才会交给实际处理该请求的引擎。
- Content script 只在 Reddit、X（含 twitter.com）和 Product Hunt 运行。

完整隐私政策：https://github.com/WJDdidi-1/transcreate-copilot/blob/main/PRIVACY.md

### 使用前须知

- 仅支持 Chrome / Chromium。
- Chrome 内置 AI 取决于 Chrome 版本和设备；扩展会显示可用状态，不可用时自动回退。
- Ollama 需要先启动，并已安装至少一个模型。
- 本地模型首次需下载约 1 GB，之后使用缓存；有 WebGPU 时优先使用，否则回退到较慢的 WASM。
- 平台规则是实用默认值，不是每个社区版规的实时副本。发布前仍请阅读具体社区规则。
- 这个工具改善表达并提示文化风险；它不核实事实，也不保证帖子一定被接受。

MIT 开源协议：
https://github.com/WJDdidi-1/transcreate-copilot

## 分类建议

主分类：**生产力工具（Productivity）**  
次选：**社交与通讯（Social & Communication）**

## 语言

中文（简体）

## 关键词 / 标签建议（5 个）

1. 创译
2. 跨文化写作
3. Reddit 发帖
4. Product Hunt 发布
5. X 推文

## 支持与主页

- 支持 / 问题反馈：https://github.com/WJDdidi-1/transcreate-copilot/issues
- 项目主页：https://github.com/WJDdidi-1/transcreate-copilot
- 隐私政策：https://github.com/WJDdidi-1/transcreate-copilot/blob/main/PRIVACY.md
