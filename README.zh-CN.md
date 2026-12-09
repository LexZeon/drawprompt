<p align="right"><a href="README.md"><kbd>　English　→　</kbd></a></p>

<h1 align="center">DrawPrompt</h1>
<p align="center"><strong>有些意思画出来比说出来快。你画，你的 coding agent 来读。</strong></p>

DrawPrompt 是一个装进 coding agent 的 skill。它在你的浏览器里打开一块画板，你随手画、拉个思维导图、在截图上圈一圈，或者打字、说话。点一下，Agent 拿到一张图，加一份它能逐行读的文字。反过来也行：Agent 把它理解的项目画给你看，你直接在图上改，就是回答。

<p align="center"><a href="#install"><b>🚀 安装</b></a> · <a href="#both-ways">🔁 用图对话</a> · <a href="#features">✨ 它能做什么</a> · <a href="#privacy">🔒 隐私</a> · <a href="#status">🧪 测过什么</a></p>

<p align="center"><img src="docs/media/hero.zh.gif" alt="画板的录屏：用键盘搭出一张思维导图，两个方框用一条标着“调用”的箭头连起来，手绘圈出一项，右侧面板显示 Agent 将读到的文字，最后把草图交出去" width="860"></p>

<table>
<tr>
<td width="50%" align="center"><img src="docs/media/draw.zh.png" alt="画板上有一张思维导图、两个用带标签箭头连起来的方框、一个手绘的圈和一句打出来的话"><br><b>导图、方框、箭头、手绘和打字，都在一块板上</b></td>
<td width="50%" align="center"><img src="docs/media/brief.zh.png" alt="画板上的“项目说明”模板：目标、用户、必须有、以后再说、明确不做、外观和感觉、技术限制、怎样算完成"><br><b>模板问的是 Agent 需要知道的事</b></td>
</tr>
<tr>
<td align="center"><img src="docs/media/reads.zh.png" alt="右侧面板显示草图的文字版：连线、方框位置，以及需要看图的手绘笔画"><br><b>Agent 会读到什么，你自己看得到</b></td>
<td align="center"><img src="docs/media/tour.zh.png" alt="Agent 画的项目地图，带着已完成、进行中、未开始的标记，一张讲解卡片正在说明其中一个分支"><br><b>Agent 把项目画给你，再带你看一遍</b></td>
</tr>
<tr>
<td align="center"><img src="docs/media/stamp.zh.gif" alt="录屏：用户在 Agent 的地图上盖了问号、叉和感叹号，给一个节点贴了便签，并在方案 B 上打了勾"><br><b>盖章就是回答，也可以贴一张便签</b></td>
<td align="center"><img src="docs/media/changed.zh.png" alt="面板列出用户改了什么：三个印章、一条留言和选中的方案"><br><b>Agent 读到的正是你改了什么</b></td>
</tr>
</table>

<p align="center"><sub>以上是真实画板的录屏和截图，由脚本发出鼠标和键盘操作，播放时加了速。脚本在 <a href="tools/media">tools/media</a>。</sub></p>

交到 Agent 手里的是这样一张图：

<p align="center"><img src="docs/demo.png" alt="DrawPrompt 导出的草图：一张思维导图、三个连起来的方框、手写字和一条荧光笔标注" width="720"></p>

同时带着这样的文字（节选自 [docs/demo-brief.md](docs/demo-brief.md)，示例是英文界面下导出的）：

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

<a id="install"></a>
## 🚀 安装

把这句话发给你的 Agent（Claude Code、Codex、Cursor、OpenCode、Gemini CLI……）：

> 请按照 https://github.com/LexZeon/drawprompt 仓库里的 AGENTS.md 安装 DrawPrompt。

也可以自己装。只需要 [Node.js](https://nodejs.org) 18 或更高版本。

```bash
git clone https://github.com/LexZeon/drawprompt
cd drawprompt
node install.mjs
```

安装脚本会找出这台电脑上装了哪些 agent，把 skill 复制到各自的 skills 文件夹：Claude Code、Codex、OpenCode、Gemini CLI、Cursor、Copilot、Windsurf、Goose、Amp，以及通用的 `~/.agents/skills`。

| 想要 | 命令 |
| --- | --- |
| 只装到当前项目 | `node install.mjs --project` |
| 只装某一个 agent | `node install.mjs --agent codex` |
| 装到别的 skills 文件夹 | `node install.mjs --dir <路径>` |
| agent 不支持 skill | `node install.mjs --snippet`，把输出贴进它的 `AGENTS.md` 或规则文件 |
| 卸载（不动你的草稿） | `node install.mjs --uninstall` |

重启 Agent，然后直接说：

| 你说 | 会发生什么 |
| --- | --- |
| **「打开画板」**「我画给你看」 | 画板打开。画完点 **交给 Agent**（或 `Ctrl+Enter`）。 |
| **「把项目地图画给我看」** | Agent 画出它理解的项目，你在图上纠正。 |
| 「把你的计划画出来」「给我几个方案选」 | 你在图上划掉、调顺序、盖章，或者勾一个。 |
| 「开着画板干活」 | Agent 一边做一边在地图上更新进度，你随时可以盖「停」或留言。 |
| 「我改一下刚才那张图」 | 重新打开同一张草稿。 |

<a id="both-ways"></a>
## 🔁 用图对话

这是它和普通白板不一样的地方。Agent 先画，并标出哪些做完了、哪些正在做、哪些还没动。你不用写回复，直接盖章、改名、拖动、划掉，或者勾一个方案。

<p align="center"><img src="docs/reply.png" alt="Agent 画的项目地图，上面有用户盖的章：一个问号、一个感叹号、一个叉、两条留言，以及方案 B 上的勾" width="720"></p>

Agent 从这张图上读到的是（示例是英文界面；中文界面下这段是中文）：

```markdown
## What the user changed (compared with the agent's version)
- "Voice next-step" renamed to "Hands-free next step"
- Stamped "Fuzzy match" as "has a question"
- Note on "Fuzzy match": Is plain substring enough?
- Stamped "Cook mode" as "important / do first"
- Stamped "Share a recipe" as "no / rejected"
- Note on "Share a recipe": Not in v1
- Stamped "B: Cook mode first" as "fine / agreed"
```

原样交回去，就等于「对，就是这样」。同一张图可以来回改很多轮。

<a id="features"></a>
## ✨ 它能做什么

**你来画**

- ✏️ **随手画**：画笔跟着压感变粗细。支持笔尾橡皮、手掌防误触，触屏双指缩放。
- 🌳 **思维导图和树状图**：按 `M` 点一下建节点，`Tab` 加子项，`Enter` 加同级，自动排版。
- 🔗 **有含义的箭头**：从一个图形拖到另一个图形，点一下标上依赖、调用、数据流、包含、然后、导致。
- 📋 **模板，让 Agent 一次听懂**：「项目简报」把目标、用户、做什么不做什么、限制、怎样算做完都摆好，填空就行。另有加功能、修问题、系统结构、用户旅程、流程图、页面线框、时间线、两栏对比、写作大纲、学习计划、行程安排。
- ⌨️ **不想画也行**：打字写说明，用缩进大纲直接生成导图，或者点话筒说话。
- 🖼️ **在截图上标注**：粘贴或拖入图片，直接在上面圈画。

**Agent 来画**

- 🗺️ **项目地图**：Agent 把它心里的结构画出来，节点可以连到具体文件。
- ✅ **盖章和留言**：选中任何东西，点一下盖上 ✓ ✕ ? ! 或「停」，也可以贴一张便签（打字或语音）。
- 🧭 **计划和方案**：Agent 摆出步骤，或者两到四个方案，你在图上回答。
- 📡 **活地图**：画板一直开着。Agent 干活时在图上标进度，你盖的章它不用等你交图就能读到。
- 🎬 **带你看一遍**：Agent 按顺序点亮节点，每个配一句话。

**其他**

- 💾 **草稿不会丢**：边画边自动保存到 `~/.drawprompt/drafts`，可以再打开、修改、重新发送；删除只是移进 `.trash`。
- 📌 **每个项目记住自己的地图**：下次打开还是你改过的那张。
- 📱 **换平板画**：加 `--lan` 后，同一网络里的设备可以用一条带密钥的链接打开画板。默认关闭。
- 🌍 **五种语言**：简体中文、English、日本語、한국어、Español。画板跟随浏览器语言，也有语言菜单；交给 Agent 的文字跟着同一种语言。
- 🪶 **零依赖**：一个 HTML 文件加一个 Node 脚本。

## ⌨️ 快捷键

| 键 | 作用 |
| --- | --- |
| `V` `P` `H` `E` | 选择 / 画笔 / 荧光笔 / 橡皮 |
| `R` `O` `A` `T` `M` | 方框 / 圆圈 / 箭头 / 文字 / 导图节点 |
| `Tab` `Enter` | 选中节点时：加子项 / 加同级 |
| 双击、`F2`、`Enter` | 改文字（方框、圆圈、箭头上也能写字） |
| `1`–`6` | 换颜色 |
| 空格拖动、`Ctrl`+滚轮 | 平移 / 缩放 |
| `Ctrl+Z` / `Ctrl+Shift+Z` | 撤销 / 重做 |
| `Ctrl+Enter` | 交给 Agent |

## 🧩 不通过 Agent 也能用

自己开着画板，画完点 **保存到项目**，再跟任何 agent 说「看 `.drawprompt/latest`」：

```bash
node skills/drawprompt/scripts/drawprompt.mjs --serve
```

或者直接双击 `skills/drawprompt/app/index.html`，画完点 **复制图片**，粘贴进任何能看图的对话框。

## ⚙️ 它是怎么工作的

```
Agent ──运行──▶ drawprompt.mjs ──打开──▶ 浏览器里的画板（127.0.0.1）
                     ▲                          │ 自动保存草稿
                     │                          ▼
   stdout: 图片路径 + 文字   ◀── 交给 Agent ── ~/.drawprompt/drafts
   项目/.drawprompt/<时间>/sketch.png · sketch.md · scene.json
```

脚本会一直等到你点 **交给 Agent**，然后把结果打印出来并退出，所以 Agent 不需要反复查询。结果写在项目的 `.drawprompt/` 文件夹里，这个文件夹自带 `.gitignore`，草图不会被误提交。

[skills/drawprompt/SKILL.md](skills/drawprompt/SKILL.md) 是给 Agent 读的说明。`node skills/drawprompt/scripts/drawprompt.mjs --help` 列出全部选项。

<a id="privacy"></a>
## 🔒 隐私

- 画板只在你的电脑上运行。脚本只接受来自 `127.0.0.1` 的请求，不上传任何东西。
- `--lan` 默认关闭。打开后，别的设备需要链接里的密钥才能进来。
- 语音输入用的是浏览器自带的语音识别，只在你点话筒时启动。部分浏览器会把音频发到它自己的云端服务。介意的话用系统听写（Windows 按 `Win+H`，Mac 按两下 `Fn`）或直接打字。
- 草图会进入 Agent 的上下文，和你发给它的任何图片一样。

<a id="status"></a>
## 🧪 测过什么

这是第一个版本，和 Claude 一起做的，在一台 Windows 11 电脑的桌面浏览器里检查过。

- **在浏览器里亲手试过：** 画笔、方框、箭头、文字、思维导图、模板、盖章和留言、方案选择、交给 Agent、刷新后改动还在、Agent 的地图和改动清单、活地图，以及窄窗口和手机宽度。
- **还没试过：** 语音输入、真实的触屏和手写笔、真实平板走 `--lan`、「打开文件」按钮、macOS 和 Linux。
- **翻译：** 日本語、한국어、Español 是 Claude 翻译的，没有母语者校对过，欢迎纠正。

## 🌍 加一种语言

在 `skills/drawprompt/app/index.html` 的 `I18N` 里复制一份 `en`，改成你的语言代码，然后翻译。漏掉的词会自动显示英文。`node tools/check-i18n.mjs` 会列出漏了哪些。

## 🙏 致谢

设计上学了 [Excalidraw](https://github.com/excalidraw/excalidraw) 的手绘质感、[tldraw](https://github.com/tldraw/tldraw) 的「画出来再让 AI 做」，以及 [agent-canvas](https://github.com/WHQ25/agent-canvas) 这类让 agent 往画布上画图的 skill。DrawPrompt 主要走反方向：人画给 agent 看，并把图翻译成文字。代码是独立实现，没有第三方依赖。

[MIT 许可](LICENSE)。
