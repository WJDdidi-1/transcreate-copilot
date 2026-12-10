# V2EX 分享创造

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
- MCP Server 目前从仓库构建后运行；npm 包名是 `@transcreate/mcp-server`

扩展源码在 archive/extension 里，只作历史保留。

仓库：https://github.com/WJDdidi-1/transcreate-copilot

如果你有一篇一直发不出去的帖子，跑一下审计，告诉我哪条规则不对。你会给这个社区加哪条规则？
