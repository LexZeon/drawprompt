# DrawPrompt

**画给 Agent 看。** 有些意思用嘴说不清：页面长什么样、模块怎么连、一个大项目到底要什么。DrawPrompt 是一个装进 coding agent 的 skill：它在你的浏览器里打开一块画板，你随手画、拉个思维导图、贴张截图圈一圈，或者干脆打字、说话。画完点一下，Agent 拿到的是一张图，加一份它读得懂的文字。

*Sketch it for your agent. English below.*

![DrawPrompt 导出的草图](docs/demo.png)

上面这张图交到 Agent 手里时，同时附带这样的文字（节选自 [docs/demo-brief.md](docs/demo-brief.md)）：

```markdown
## Mind map / tree
- Recipe app
  - Must have
    - Add by photo
    - Search by ingredient
    - Cook mode
## Connectors / relations
- "Phone" → "API" (calls)
- "Add by photo" → "OCR service" (depends on)
```

## 它能做什么

- **随手画**：画笔有粗细变化，支持手写笔压感、笔尾橡皮、手掌防误触；触屏双指缩放。
- **思维导图 / 树状图**：按 `M` 点一下建节点，`Tab` 加子项，`Enter` 加同级，自动排版。触屏上选中节点会浮出同样的按钮。
- **带关系的连线**：从一个图形拖到另一个图形自动吸附，一点就能标上「依赖 / 调用 / 数据流 / 包含 / 然后 / 导致」。
- **模板，让 Agent 一次听懂**：「项目简报」把目标、用户、必须有 / 以后再说 / 明确不要、长什么样、技术限制、怎样算做完都摆好，填空就行。另有加功能、修问题、系统结构、用户旅程、流程图、页面线框、时间线、两栏对比，以及写作大纲、学习计划、行程安排。
- **不想画也行**：右侧可以打字写说明、用缩进大纲直接生成导图（改大纲，导图跟着变）、或者点话筒说话。
- **贴截图来标注**：粘贴或拖入图片，直接在上面圈画。
- **图变成文字**：导图变成缩进大纲，连线变成 `A → B（关系）` 和一段 Mermaid，方框带上大致位置。面板里的「Agent 读到的」可以随时预览。
- **Agent 先画，你来改**：Agent 可以用同一套导图和连线先把它理解的结构画出来，你只改不对的地方。
- **用图对话**：Agent 可以把它理解的项目地图画给你看；你改名、拖动、连线、圈一下，这些改动会自动列成「用户改了什么」交回给它，原样交回就等于确认。可以在同一张图上来回多轮。
- **盖章和留言**：选中任何东西，一点就盖上 ✓ ✕ ? ! 或「停」，也可以贴一张便签（打字或语音）。Agent 读到的是「用户否决了 X」「用户在 Y 上留言：…」。
- **方案选择题和计划图**：Agent 把几个方案并排画出来让你圈一个，或者把打算做的步骤画出来，你划掉、调顺序、标上「先别动」。
- **活地图**：画板可以一直开着。Agent 干活时在图上标出做完了、正在做、还没动，你盖的章和留言它不用等你交图就能读到。
- **带你看一遍**：Agent 可以按顺序点亮节点并配一句解说，也可以把它截的图放上来让你圈。
- **项目地图常驻**：每个项目记住自己的地图，下次打开还是你改过的那张；节点可以连到具体文件。
- **换设备画**：加 `--lan` 后，同一网络里的平板可以用一条带密钥的链接打开画板。默认关闭。
- **草稿不会丢**：边画边自动保存到本机 `~/.drawprompt/drafts`，关掉页面也在；发过的草稿可以再打开、修改、重新发送；删除只是移进 `.trash`。
- **多语言界面**：简体中文、English、日本語、한국어、Español，跟随浏览器语言，也可以在画板上切换。新功能的文案和交给 Agent 的文字都跟着语言走。加一种语言只要复制一份 `en` 文案，漏翻的会自动显示英文；`node tools/check-i18n.mjs` 会列出漏了哪些。
- **零依赖、全本地**：一个 HTML 文件加一个 Node 脚本，只监听 `127.0.0.1`，不联网。

## 安装

需要 [Node.js](https://nodejs.org) 18 或更高版本。

```bash
git clone https://github.com/LexZeon/drawprompt
cd drawprompt
node install.mjs
```

安装脚本会找出这台机器上装了哪些 agent，把 skill 复制到各自的 skills 文件夹：Claude Code、Codex、OpenCode、Gemini CLI、Cursor、Copilot、Windsurf、Goose、Amp，以及通用的 `~/.agents/skills`。

| 想要 | 命令 |
| --- | --- |
| 只装到当前项目 | `node install.mjs --project` |
| 只装某一个 agent | `node install.mjs --agent codex` |
| 装到任意 skills 文件夹 | `node install.mjs --dir <路径>` |
| agent 不支持 skill | `node install.mjs --snippet`，把输出贴进它的 `AGENTS.md` 或规则文件 |
| 卸载（不动你的草稿） | `node install.mjs --uninstall` |

各家 agent 的 skills 路径以其文档为准，如果路径变了，用 `--dir` 指过去即可。

## 使用

装好后重启 agent，然后直接说：

- 「打开画板」「我画给你看」：Agent 打开画板，等你画完。点 **交给 Agent**（或 `Ctrl+Enter`），它就收到了。
- 「你先把你理解的结构画出来」：Agent 先画一版，你改完再交回去。
- 「把项目地图画给我看」：Agent 画出它理解的项目结构，你直接在图上纠正，它读到的是你改了哪几处。
- 「把你的计划画出来」「给我几个方案选」：你在图上划掉、盖章、圈一个。
- 「开着画板干活」：Agent 一边做一边在地图上更新进度，你随时盖「停」或留言。
- 「我改一下刚才那张图」：重新打开同一张草稿。
- 「看我的草图」：读取这个项目里最近保存的一张。

不通过 agent 也能用。自己开着画板，画完点「保存到项目」，再跟任何 agent 说「看 `.drawprompt/latest`」：

```bash
node skills/drawprompt/scripts/drawprompt.mjs --serve
```

甚至可以直接双击 `skills/drawprompt/app/index.html`，画完点「复制图片」粘贴进对话框，适用于任何能看图的 AI。

### 快捷键

| 键 | 作用 |
| --- | --- |
| `V` `P` `H` `E` | 选择 / 画笔 / 荧光笔 / 橡皮 |
| `R` `O` `A` `T` `M` | 方框 / 圆圈 / 箭头 / 文字 / 导图节点 |
| `Tab` `Enter` | 选中节点时：加子项 / 加同级 |
| 双击、`F2` | 改文字（方框、圆圈、箭头上也能写字） |
| `1`–`6` | 换颜色 |
| 空格拖动、`Ctrl`+滚轮 | 平移 / 缩放 |
| `Ctrl+Z` / `Ctrl+Shift+Z` | 撤销 / 重做 |
| `Ctrl+Enter` | 交给 Agent |

## 它是怎么工作的

```
Agent ──运行──▶ drawprompt.mjs ──打开──▶ 浏览器里的画板（127.0.0.1）
                     ▲                          │ 自动保存草稿
                     │                          ▼
   stdout: 图片路径 + 文字   ◀── 交给 Agent ── ~/.drawprompt/drafts
   项目/.drawprompt/<时间>/sketch.png · sketch.md · scene.json
```

脚本会一直等到你点「交给 Agent」，然后把结果打印出来并退出，所以 Agent 不需要轮询。结果写在项目的 `.drawprompt/` 里，这个文件夹自带 `.gitignore`，草图不会被误提交。

## 隐私

- 画板只在本机运行，脚本只接受来自 `127.0.0.1` 的请求。
- 语音输入用的是浏览器自带的语音识别，只在你点话筒时启动；部分浏览器会把音频发到它自己的云端识别服务。介意的话用系统听写（Windows `Win+H`，Mac 按两下 `Fn`）或直接打字。
- 草图会进入 Agent 的上下文，和你发给它的任何图片一样。

## 参考与致谢

设计上受这些项目启发：[Excalidraw](https://github.com/excalidraw/excalidraw) 的手绘质感，[tldraw](https://github.com/tldraw/tldraw) 的「画出来再让 AI 做」，以及 [agent-canvas](https://github.com/WHQ25/agent-canvas) 这类让 agent 往画布上画图的 skill。DrawPrompt 走的是反方向：主要让**人**画给 agent 看，并且把图翻译成文字。代码为独立实现，无第三方依赖。

## License

MIT

---

## English

**DrawPrompt** is a skill for coding agents (Claude Code, Codex, OpenCode, Gemini CLI, Cursor and others). It opens a local sketch board in your browser. You draw, build a mind map, annotate a screenshot, type or dictate. One click hands your agent a PNG plus a text brief it can actually parse: the mind map as an outline, connectors as `A → B (relation)` and a Mermaid graph, boxes with rough positions, and your notes.

- Freehand pen with pressure, stylus tail eraser, palm rejection, pinch zoom
- Mind maps and trees with `Tab` / `Enter`, auto layout; the same actions as floating buttons on touch screens
- Connectors that snap between shapes, with one-tap relation labels
- Templates that get you understood in one go: Project brief, Add a feature, Fix a problem, System layout, User journey, plus flowchart, wireframe, timeline, compare
- Type an indented outline to generate the map, or dictate notes
- The agent can pre-draw its understanding (`--seed`) and you correct it
- Talk through the picture: the agent shows its project map (`--map`), you edit it, and it reads a list of exactly what you changed; repeat on the same picture with `--resume <id>`
- Stamps (✓ ✕ ? ! Hold) and notes on anything, typed or dictated; the agent reads them as statements
- The agent can show a plan, side-by-side options, a guided walkthrough, or a screenshot for you to circle
- Live board (`--live`): the agent updates progress on the map while it works and reads your stamps without a full hand-over
- Each project remembers its map; nodes can point at files; `--lan` (off by default) lets a tablet on the same network join through a secret link
- Drafts auto-save to `~/.drawprompt/drafts`; reopen, revise and resend any time
- UI in 简体中文, English, 日本語, 한국어 and Español (follows the browser, switchable on the board; untranslated strings fall back to English; `node tools/check-i18n.mjs` checks completeness), zero dependencies, local only

```bash
git clone https://github.com/LexZeon/drawprompt && cd drawprompt
node install.mjs            # installs for every agent it finds
```

Then tell your agent "open the sketch board". See [skills/drawprompt/SKILL.md](skills/drawprompt/SKILL.md) for everything the agent can do, and `node skills/drawprompt/scripts/drawprompt.mjs --help` for the CLI.
