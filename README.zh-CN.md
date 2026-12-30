<div align="center">

<p align="right"><a href="README.md"><kbd>　English　→　</kbd></a></p>

<img src=".claude-plugin/icon.png" alt="" width="72">

# DrawPrompt

<b>有些意思画出来比说出来快。你画，你的 coding agent 来读。</b>

<a href="https://github.com/LexZeon/drawprompt/actions/workflows/test.yml"><img src="https://github.com/LexZeon/drawprompt/actions/workflows/test.yml/badge.svg" alt="在 Windows、macOS、Linux 上的自动测试"></a> <a href="CHANGELOG.md"><img src="https://img.shields.io/github/package-json/v/LexZeon/drawprompt?label=version" alt="版本和改动记录"></a> <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT"></a> <img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="零依赖">

<img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/hero.zh.gif" alt="画板的录屏：用键盘搭出一张思维导图，两个方框用一条标着“调用”的箭头连起来，手绘圈出一项，右侧面板显示 Agent 将读到的文字，最后把草图交出去" width="100%">

<a href="#start"><b>🌱 第一次用？从这里开始</b></a> · <a href="#install">🚀 安装</a> · <a href="#features">✨ 它能做什么</a> · <a href="#privacy">🔒 隐私</a> · <a href="#status">🧪 测过什么</a> · <a href="#thanks">🙏 鸣谢</a> · <a href="README.md">🌍 English</a>

</div>

> **在 Windows 上做，也只在 Windows 上亲手试过。** macOS 和 Linux 上每次推送都会跑一遍自动测试，但还没有人在上面亲手用过。触屏、手写笔、语音输入和真的读屏软件也还没试过。详见[测过什么](#status)。

项目仓库：[GitHub](https://github.com/LexZeon/drawprompt)。DrawPrompt 是一个装进 coding agent 的 skill，零依赖，开源（MIT）。

它在你的浏览器里打开一块画板。你随手画、拉个思维导图、在截图上圈一圈，或者打字、说话。点一下，Agent 就拿到一张图，外加一份它能逐行读的文字。反过来也行：Agent 把它理解的项目画给你看，你直接在图上改，就是回答。画板会一直开着：Agent 干活的时候，在上面维护一张你项目的活地图，节点还能点进去看更细的一层。

<table>
<tr>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/draw.zh.png" alt="画板上有一张思维导图、两个用带标签箭头连起来的方框、一个手绘的圈和一句打出来的话" width="100%"><br><sub><b>🖍️ 一块板上什么都能画</b><br>思维导图、方框、带含义的箭头、手绘和打字，可以混在一起。</sub></td>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/brief.zh.png" alt="画板上的“项目说明”模板：目标、用户、必须有、以后再说、明确不做、外观和感觉、技术限制、怎样算完成" width="100%"><br><sub><b>📋 模板</b><br>模板问的正是 Agent 需要知道的事，填空就行。</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/reads.zh.png" alt="右侧面板显示草图的文字版：连线、方框位置，以及需要看图的手绘笔画" width="100%"><br><sub><b>👀 它读到什么，你看得到</b><br>右边面板里就是 Agent 将要读到的文字。</sub></td>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/tour.zh.png" alt="Agent 画的项目地图，带着已完成、进行中、未开始的标记，一张讲解卡片正在说明其中一个分支" width="100%"><br><sub><b>🧭 Agent 画给你看</b><br>它把理解的项目画出来、标好进度，再带你看一遍。</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/changed.zh.png" alt="面板列出用户改了什么：三个印章、一条留言和选中的方案" width="100%"><br><sub><b>✅ 你改了什么，它就读到什么</b><br>盖的章、写的留言、选的方案，到它那里是一份改动清单。</sub></td>
<td width="50%" valign="top"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/maps-tree.zh.png" alt="「地图 · 草稿」菜单里是三张地图组成的树：recipe-app、后端、登录，上方有一个写着实时地图已开的开关" width="100%"><br><sub><b>🗺️ 地图里还有地图</b><br>所有地图在一棵树里，还有一个关掉活地图的开关。</sub></td>
</tr>
</table>

<p align="center"><b>🎞️ 动起来</b></p>
<table>
<tr>
<td width="33%" valign="top" align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/stamp.zh.gif" alt="录屏：用户在 Agent 的地图上盖了问号、叉和感叹号，给一个节点贴了便签，并在方案 B 上打了勾" width="100%"><br><sub>盖章、贴便签、勾一个方案</sub></td>
<td width="33%" valign="top" align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/maps.zh.gif" alt="录屏：项目地图的「后端」节点上有一个蓝色箭头标记，点它进入后端地图，再点「登录服务」上的标记进入第三张地图，左上角的深色按钮返回上一层" width="100%"><br><sub>点节点进到更细的一层，一键回来</sub></td>
<td width="33%" valign="top" align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-map.zh.gif" alt="点思维导图工具，打出中心主题，再用键盘加出两个分支" width="100%"><br><sub>用 Tab 和 Enter 搭思维导图</sub></td>
</tr>
</table>

<p align="center"><sub>以上都是真实画板的录屏和截图，由脚本发出鼠标和键盘操作，播放时加了速。脚本在 <a href="tools/media">tools/media</a>。</sub></p>

<a id="start"></a>

## 🌱 第一次用？从这里开始

第一种方法不需要懂任何编程。两种方法选一种。

### 方法一：先试试画板（什么都不用装）

1. 打开 [DrawPrompt 的 GitHub 页面](https://github.com/LexZeon/drawprompt)，点绿色的 **Code** 按钮，再点 **Download ZIP**。“下载”文件夹里会多出一个 `drawprompt-main.zip`。
2. 解压它。Windows：在文件上点右键，选“全部解压缩”。Mac：双击它。你会得到一个叫 `drawprompt-main` 的文件夹。
3. 打开这个文件夹，依次进入 `skills`、`drawprompt`、`app`，双击 **index.html**。浏览器会打开一个米色的页面，左边一排工具，右边一块面板。这就是画板。它只是你电脑上的一个文件，不会联网上传任何东西。

   <img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-open.zh.png" alt="刚打开的空白画板：左边是工具，右边面板里有一个深色大按钮" width="640">
4. 画点东西。最基本的五个动作就在[下面](#basics)。
5. 点右边那个深色大按钮“**复制图片给 Agent**”。页面上会出现一行小字“图片已复制”。
6. 打开任何一个能看图的 AI 对话（ChatGPT、Claude、Gemini、豆包、Kimi 等），点一下输入框，粘贴：Windows 按 `Ctrl+V`，Mac 按 `Cmd+V`。你的草图会以图片的形式出现。再写一句你想要什么，发出去。

如果浏览器不允许复制图片，画板会改成保存一个 `sketch.png` 文件。把这个文件作为附件发到对话里就行。

### 方法二：让你的 coding agent 替你打开画板

coding agent 是能在你自己电脑上干活的 AI：读文件、改文件、运行程序。Claude Code、Codex、Cursor 都是。如果你已经在用其中一个，这种方法更顺手：需要图的时候它自己打开画板，你画完它自己就收到了。

1. 像平时一样打开你的 agent。
2. 把下面这句话原样发给它：

   > 请按照 https://github.com/LexZeon/drawprompt 仓库里的 AGENTS.md 安装 DrawPrompt。

   agent 会把 DrawPrompt 下载下来并装好。这一步需要 [Node.js](https://nodejs.org)，它是一个免费的程序，有了它电脑才能运行打开画板的那个小脚本。如果 agent 说没有 Node.js，到 nodejs.org 下载标着 **LTS** 的版本，一路点“下一步”装完，再把那句话发一遍。
3. 把 agent 关掉再打开，让它发现新装的 skill。
4. 对它说“**打开画板**”。你用的应用有内置浏览器的话，画板就开在聊天旁边；没有的话，用你的默认浏览器打开。最上面显示 agent 想让你画什么。
5. 开始画。画完点右边的深色大按钮“**交给 Agent**”，页面上会盖出一个红色的“已送达”印章。

   <img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/sent.zh.png" alt="交出去之后的画板：一个红色印章和“已交给 Agent”的字样" width="640">
6. 回到 agent 的对话。它已经拿到你的图，会先告诉你它看懂了什么。

不确定有没有装 Node.js？打开“终端”，也就是输入命令的那个窗口（Windows：按一下 Windows 键，输入 `PowerShell`，回车。Mac：按 `Cmd+空格`，输入 `Terminal`，回车），输入 `node --version` 再回车。如果它回一个像 `v22.11.0` 这样的版本号（18 或更高），就是装好了。

<a id="basics"></a>

### 画板上只要会这五件事

<table>
<tr>
<td width="55%"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-draw.zh.gif" alt="用鼠标在画板上画出一条波浪线"></td>
<td><b>1. 画一笔</b><br>画板一打开，选中的就是画笔。在页面上按住鼠标，拖动，松开。触屏上用手指或手写笔应该也是一样的。</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-box.zh.gif" alt="点方框工具，拖出一个方框，双击它，在里面打出“登录”"></td>
<td><b>2. 加一个框，在里面写字</b><br>点左边工具栏里的方形。在页面上拖一下，框就出来了。在框里双击，打字，再点一下空白处。</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-map.zh.gif" alt="点思维导图工具，打出中心主题，再用键盘加出两个分支"></td>
<td><b>3. 建一张思维导图</b><br>点左边工具栏里三个圆点连在一起的图标。在页面上点一下，打出中心主题。按 <kbd>Tab</kbd> 加一个分支，打上名字。连按两下 <kbd>Enter</kbd>，在旁边再加一个分支。弄完按 <kbd>Esc</kbd>。</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-undo.zh.gif" alt="点两下左下角的撤销箭头，东西消失；再点旁边的箭头，它们又回来了"></td>
<td><b>4. 画错了？撤销</b><br>点左下角那个弯箭头，或者按 <kbd>Ctrl</kbd>+<kbd>Z</kbd>（Mac 是 <kbd>Cmd</kbd>+<kbd>Z</kbd>）。它旁边的箭头可以把刚撤掉的东西拿回来。</td>
</tr>
<tr>
<td><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/step-copy.zh.gif" alt="点右边的深色按钮，页面提示图片已复制"></td>
<td><b>5. 交出去</b><br>点右边的深色大按钮。方法一里它叫“<b>复制图片给 Agent</b>”：到对话里粘贴。方法二里它叫“<b>交给 Agent</b>”：回到对话就行。</td>
</tr>
</table>

关掉页面也不会丢：画板会自己保存，下次打开还是这张图。这一页往下是给想了解细节的人查的。

<a id="install"></a>

## 🚀 把仓库交给你的 Agent 安装

把这句话发给你的 Agent（Claude Code、Codex、Cursor、OpenCode、Gemini CLI……）：

> 请按照 https://github.com/LexZeon/drawprompt 仓库里的 AGENTS.md 安装 DrawPrompt。

**给安装它的 Agent：** 请先完整读 [AGENTS.md](AGENTS.md)，照它的五步做。装好以后别漏了第 5 步：用一两句话告诉用户三件事：装在了哪里；画板开在哪里（应用有自带的浏览器面板就开在面板里）；活地图可以在 **地图 · 草稿** 菜单里关掉。

装好后重启 Agent，然后直接说：

| 你说 | 会发生什么 |
| --- | --- |
| **「打开画板」**「我画给你看」 | 画板打开。画完点 **交给 Agent**（或 `Ctrl+Enter`）。 |
| **「把项目地图画给我看」** | Agent 画出它理解的项目，你在图上纠正。 |
| 「把你的计划画出来」「给我几个方案选」 | 你在图上划掉、调顺序、盖章，或者勾一个。 |
| 什么都不用说，这是默认的 | 画板打开之后就一直开着。Agent 一边做一边更新项目地图，你随时可以盖「停」、加节点或留言。 |
| 「把后端画细一点」 | Agent 加一张更细的地图。那个节点上会出现蓝色 ↳，点它进去。 |
| 「别更新地图了」 | 或者在 **地图 · 草稿** 菜单里关掉开关。之后只有 Agent 问你问题时才打开画板。 |
| 「我改一下刚才那张图」 | 重新打开同一张草稿。 |

**升级：** 把那句话再发给 Agent 一次就行。新版本会替换旧的，草稿和地图都保留。每个版本改了什么见 [CHANGELOG.md](CHANGELOG.md)。

不需要账号、密钥，也不用任何付费服务。画板只在你自己的电脑上运行，安装脚本只会写它自己的 `drawprompt` 文件夹。

<details>
<summary>展开看详细说明</summary>

也可以用你手头工具自带的方式：

| 用什么 | 运行 |
| --- | --- |
| Claude Code（插件） | `/plugin install drawprompt --marketplace LexZeon/drawprompt` |
| 2.1.275 之前的 Claude Code | `/plugin marketplace add LexZeon/drawprompt`，再 `/plugin install drawprompt@drawprompt` |
| `skills` 命令行（支持很多 agent） | `npx skills add LexZeon/drawprompt` |
| 只有 Node.js | 下面这两行 |

自己手动装只需要 [Node.js](https://nodejs.org) 18 或更高版本。

```bash
git clone --depth 1 https://github.com/LexZeon/drawprompt
node drawprompt/install.mjs
```

两行都在你的项目文件夹里运行，PowerShell、cmd、bash、zsh 写法一样。装完后 `drawprompt` 这个文件夹可以删掉。升级时把这两行再跑一次。

一个 skill 就是一个带 `SKILL.md` 的文件夹，所以安装脚本只做一件简单的事：把这个文件夹复制到通用的 skills 文件夹 `~/.agents/skills`（Codex、Antigravity、OpenCode、DeepSeek Harness 等都会读这里），再给只认自己文件夹的 agent 各放一份（Claude Code、Antigravity、Gemini CLI、Cursor、Copilot、Windsurf、Goose、Amp，电脑上有哪个放哪个）。如果是 agent 在沙箱里运行它、主目录写不进去，它会改装到当前项目的 `.agents/skills` 并告诉你。

| 想要 | 命令 |
| --- | --- |
| 只装到当前项目 | `node drawprompt/install.mjs --project` |
| 只装某一个 agent | `node drawprompt/install.mjs --agent claude-code` |
| 装到别的 skills 文件夹 | `node drawprompt/install.mjs --dir <路径>` |
| agent 不支持 skill | `node drawprompt/install.mjs --snippet`，把输出贴进它的 `AGENTS.md` 或规则文件 |
| 卸载（不动你的草稿） | `node drawprompt/install.mjs --uninstall` |

</details>

<a id="features"></a>

## ✨ 它能做什么

**你来画**

- ✏️ **随手画**：画笔跟着压感变粗细。支持笔尾橡皮、手掌防误触，触屏双指缩放。
- 🌳 **思维导图和树状图，可以混着用**：按 `M` 点一下建节点，`Tab` 加子项，`Enter` 加同级，自动排版。任何一枝都能换一种长法：选中它的节点，点 **改成树** 或 **改成导图**。
- 🔗 **有含义的箭头**：从一个图形拖到另一个图形，点一下标上依赖、调用、数据流、包含、然后、导致。
- 📋 **模板，让 Agent 一次听懂**：「项目简报」把目标、用户、做什么不做什么、限制、怎样算做完都摆好，填空就行。另有加功能、修问题、系统结构、用户旅程、流程图、页面线框、时间线、两栏对比、写作大纲、学习计划、行程安排。
- ⌨️ **不想画也行**：打字写说明，用缩进大纲直接生成导图，或者点话筒说话。
- 🖼️ **在截图上标注**：粘贴或拖入图片，直接在上面圈画。
- 📎 **文件、文件夹、图片直接拖进来**：每个文件变成一张带图标的卡片。拖到方块上就挂在它下面，跟着它走。Agent 拿到的是文件在你电脑上的位置，打开的是真东西。粘贴一段路径，或者从编辑器里把文件拖过来，也会变成卡片。
- 🧷 **什么都能连线**：线的两头可以是方块、文字、图片、文件，甚至一笔手绘。每条连线都会写成「A → B」交给 Agent。

**Agent 来画**

- 🗺️ **项目地图**：Agent 把它心里的结构画出来，节点可以连到具体文件。
- ✅ **盖章和留言**：选中任何东西，点一下盖上 ✓ ✕ ? ! 或「停」，也可以贴一张便签（打字或语音）。
- 🧭 **计划和方案**：Agent 摆出步骤，或者两到四个方案，你在图上回答。
- 📡 **活地图，默认开着**：画板一直开着。Agent 干活时在图上标进度，你盖的章、写的留言、加的节点，它不用等你交图就能读到。
- 🪜 **地图套地图**：任何节点都可以点开一张更细的地图。有面包屑、返回上一层的按钮、所有地图的树，每张地图各自撤销。
- 🎬 **带你看一遍**：Agent 按顺序点亮节点，每个配一句话。

**其他**

- 💾 **草稿不会丢**：边画边自动保存，可以再打开、修改、重新发送；删除只是移进回收站。两个标签页或两台设备开着同一张图时，两边的改动会合在一起，谁也不会盖掉谁；两边改了同一处文字时，另一份会存成草稿。万一哪里都写不进去，画板会明说、一直重试，并让你下载一份副本，把它拖回画板就能打开。
- 📌 **每个项目记住自己的地图**：下次打开还是你改过的那张。
- 📱 **换平板画**：加 `--lan` 后，同一网络里的设备可以用一条带密钥的链接打开画板。默认关闭。
- 🪟 **就在聊天旁边**：在自带浏览器面板的应用里（Claude 桌面版、Codex、Antigravity 等），Agent 会把画板开在那个面板里，不用另开浏览器窗口。窄面板也排得下。
- 🌍 **五种语言**：简体中文、English、日本語、한국어、Español。画板跟随浏览器语言，也有语言菜单；交给 Agent 的文字跟着同一种语言。
- 🪶 **零依赖**：一个 HTML 文件加一个 Node 脚本。

<a id="both-ways"></a>

### 🔁 用图对话

这是它和普通白板不一样的地方。Agent 先画，并标出哪些做完了、哪些正在做、哪些还没动。你不用写回复，直接盖章、改名、拖动、划掉，或者勾一个方案。原样交回去，就等于「对，就是这样」；同一张图可以来回改很多轮。

<p align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/reply.png" alt="Agent 画的项目地图，上面有用户盖的章：一个问号、一个感叹号、一个叉、两条留言，以及方案 B 上的勾" width="720"></p>

<details>
<summary>展开看详细说明</summary>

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

你画给 Agent 的时候，它拿到的是这样一张图：

<p align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/demo.png" alt="DrawPrompt 导出的草图：一张思维导图、三个连起来的方框、手写字和一条荧光笔标注" width="720"></p>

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

</details>

<a id="live-map"></a>

### 🗺️ 一直陪着你的地图

在一个项目里打开过画板之后，它就留在浏览器的一个标签页里，Agent 会在上面维护一张项目地图。不用你开口要。

<p align="center"><img src="https://raw.githubusercontent.com/LexZeon/drawprompt/media/docs/media/maps-deep.zh.png" alt="画板进到第二层：左上角的深色按钮写着返回后端，面包屑是 recipe-app、后端、登录，顶部写着 Agent 说：正在做登录，登录地图里注册已做完、登录正在做、令牌和找回密码还没动" width="860"></p>

- **永远有一张主地图。** Agent 在上面标出正在做的（◐）、做完的（●）和还没动的（○），有要紧的事时在顶部说一句话。
- **地图里还有地图。** 带蓝色 ↳ 的节点后面有一张更细的地图，点 ↳ 进去；左上角的深色按钮回到上一层。
- **你随时可以加东西。** 加节点、盖章、写留言、在上面画。几秒钟后 Agent 就看得到，不用你点交图。
- **回一句话，或者喊停。** 顶部的卡片里有一个回复框：打一句话按 <kbd>Enter</kbd>，Agent 下一步就会读到。**停一下** 是让它先停手，问清楚你再继续。
- **你说了算。** **地图 · 草稿** 菜单里的开关可以关掉活地图，之后只有 Agent 问你问题时才打开画板。

<details>
<summary>展开看详细说明</summary>

- 进出地图也可以用键盘：选中节点按 <kbd>Alt</kbd>+<kbd>↓</kbd> 进去，<kbd>Alt</kbd>+<kbd>↑</kbd> 回到上一层，浏览器的后退键也行。面包屑告诉你现在在哪，**地图 · 草稿** 菜单里把所有地图列成一棵树。
- Agent 需要的时候，可以随时看任何一张地图。如果它正等着你画图，你在回复框里打的那句话就算你的回答，它马上接着干。
- **当场要更多细节。** 选中一个节点，点 **子地图**：打开一张以它为中心的新地图。你可以自己画，也可以放着，让 Agent 来补。
- **到处都能撤销。** <kbd>Ctrl</kbd>+<kbd>Z</kbd> 和 <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd>，或者左下角的两个箭头。每张地图有自己的撤销记录，Agent 刚改的内容也算一步，可以撤回。
- 从列表里移除一张地图，画的内容还会留在草稿里。

</details>

### 🧩 不通过 Agent 也能用

直接双击 `skills/drawprompt/app/index.html`，画完点 **复制图片**，粘贴进任何能看图的对话框。或者自己开着画板，画完点 **保存到项目**，再跟任何 agent 说「看 `.drawprompt/latest`」：

```bash
node skills/drawprompt/scripts/drawprompt.mjs --serve
```

### ⌨️ 快捷键

<details>
<summary>展开看详细说明</summary>

| 键 | 作用 |
| --- | --- |
| `V` `P` `H` `E` | 选择 / 画笔 / 荧光笔 / 橡皮 |
| `R` `O` `A` `T` `M` | 方框 / 圆圈 / 箭头 / 文字 / 导图节点 |
| `Tab` `Enter` | 选中节点时：加子项 / 加同级 |
| 双击、`F2`、`Enter` | 改文字（方框、圆圈、箭头上也能写字） |
| `1`–`6` | 换颜色 |
| `Shift+T` | 一键整理：按关系把整张图重新排好 |
| `+` `-` `0`、滚轮 | 放大 / 缩小 / 原大（点底部的百分比，菜单里列着全部方式） |
| `Shift+1` `Shift+2` | 看全部 / 看选中的 |
| 空格拖动、右键拖动、`Shift`+滚轮 | 移动画布（触摸板用两指） |
| `Ctrl+Z` / `Ctrl+Shift+Z` | 撤销 / 重做 |
| `Alt+↑` / `Alt+↓` | 回到上一层地图 / 进入选中节点的地图 |
| `Ctrl+Enter` | 交给 Agent |

</details>

<a id="privacy"></a>

## 🔒 隐私

- 画板只在你的电脑上运行。脚本只接受来自 `127.0.0.1` 的请求，不上传任何东西。
- 活地图开着的时候，Agent 随时可以读画板上的内容，不只是在你点 **交给 Agent** 的时候。按钮旁边写着这一点。如果你希望它只在你交图时才看到，在 **地图 · 草稿** 菜单里把开关关掉。
- 草图会进入 Agent 的上下文，和你发给它的任何图片一样。

<details>
<summary>展开看详细说明</summary>

- 你拖到画板上的文件，画板会在项目文件夹里按文件名、大小、修改时间去找，这样 Agent 拿到的是它真正的位置。项目之外的文件，20 MB 以内的会复制一份到项目的 `.drawprompt/files/`；更大的不复制，卡片上会请你把路径贴进去。画板不会去翻你硬盘上别的地方。这些位置会写进交给 Agent 的文字里。
- `--lan` 默认关闭。打开后，别的设备需要链接里的密钥才能进来。
- 语音输入用的是浏览器自带的语音识别，只在你点话筒时启动。部分浏览器会把音频发到它自己的云端服务。介意的话用系统听写（Windows 按 `Win+H`，Mac 按两下 `Fn`）或直接打字。
- 草稿存在 `~/.drawprompt/drafts`（Agent 的沙箱不让写主目录时，改存到项目的 `.drawprompt/home/drafts`），删除只是移进 `.trash`。交给 Agent 的结果写在项目的 `.drawprompt/` 文件夹里，这个文件夹自带 `.gitignore`，草图不会被误提交。
- 它在设计上防住了什么、发现安全问题怎么报告，见 [SECURITY.md](SECURITY.md)。

</details>

<a id="status"></a>

## 🧪 测过什么

和 Claude 一起做的，在一台 Windows 11 电脑上检查过。

- **亲手试过：** 画板的主要功能、活地图和子地图、拖文件进来、窄面板和手机宽度。用那句话在 Codex 和 Antigravity 的桌面应用里装过；在它们和 Claude 桌面版自带的浏览器面板里画过、交过图。
- **自动测试：** 每次推送都在 Windows、macOS、Linux 上，用 Node 18 和 24 各跑一遍，共 30 多项。
- **还没试过：** 语音输入、真实的触屏和手写笔、真实平板走 `--lan`、真的读屏软件；macOS 和 Linux 上还没有人手动用过；日、韩、西语没有母语者校对过。

<details>
<summary>展开看每一版的详细记录</summary>

- **在浏览器里亲手试过：** 画笔、方框、箭头、文字、思维导图、模板、盖章和留言、方案选择、交给 Agent、刷新后改动还在、Agent 的地图和改动清单、活地图，以及窄窗口和手机宽度。
- **活地图和地图套地图（0.2 新增）：** 在桌面浏览器里试过，画板由命令行启动：进入子地图和返回（标记、按钮、快捷键、浏览器后退）、地图树、开关、跨地图的撤销和重做、页面开着时 Agent 加地图和节点、Agent 不等交图直接读地图。`claude plugin validate` 通过。没试过：`/plugin install` 和 `npx skills add` 这两行从头到尾走一遍、会杀掉后台进程的 agent（那种情况用 `--live --foreground`）。
- **回复框、停一下和这一轮加固（0.2.1）：** 同样在 Windows 上试过：打一句话立刻结束 Agent 的等待、「停一下」进到收件箱、两个标签页开同一张地图会互相跟上、正在改节点文字时 Agent 推来更新（它会等你改完）、提问的命令被杀掉之后再交图（交的图进收件箱）、`latest/` 里的文件被别的程序占着时交图、画板开着时给项目文件夹改名、`--stop` 之后马上再启动、`.drawprompt` 文件夹被删后画板自己退出。没试过：提问等待期间电脑休眠，以及这些在 macOS 和 Linux 上的表现。
- **拖入文件、什么都能连线、新的安装脚本（0.3.0）：** 在 Windows 上、Claude 桌面版自带的浏览器面板里，对着命令行启动的画板试过：拖进一个文件、一次拖进好几个；项目里的文件（能找到它的位置）；项目外的文件（复制一份到 `.drawprompt/files`）；超过 20 MB 的文件（不复制，把路径打进卡片）；粘贴一个文件路径、一个文件夹路径；把文件或图片挂到节点、方框、文字上，再拖开、拖到另一个节点；思维导图给挂着的东西让出位置；从文件连线到节点、从一笔手绘连线到文件；擦掉连着线的那一笔；撤销、刷新、交给 Agent、Agent 读画板；1360、620、480 三种宽度都看过。拖放是用脚本模拟的：真正从文件管理器拖进来、拖进一个文件夹，还没试过。安装脚本对着一个临时的"假主目录"跑过：首次安装、更新、主目录写不进去（改装到项目里）、在下载目录里运行、卸载。分别问过 Codex 和 Antigravity（不让它们执行任何命令）看不看得到这个 skill：两家在 `~/.agents/skills` 和项目的 `.agents/skills` 里都找到了。"一句话安装"从头到尾**还没有**在任何一家无人值守地跑通：Antigravity 克隆完仓库，停在需要用户批准的安装命令上；Codex 的 Windows 沙箱要管理员确认才能启动；DeepSeek Harness 的命令行没有 API 密钥。也还没试过：把画板开在 Codex、Antigravity 自带的浏览器面板里。
- **在各家 Agent 自己的桌面应用里（0.3.0，2026-12-10）：** 把那句安装的话分别打进 Windows 上的 Codex 和 Antigravity 桌面版，各用一个空的测试项目，地址指向本机上的仓库副本而不是 GitHub（新版本当时还没推送）。Codex 约一分半装完，中途没有任何询问：skill 装进了 `~/.agents/skills` 和另外四家 Agent 自己的文件夹；它自带的审查不让删下载下来的文件夹，它如实说了。Antigravity 的沙箱不让写主目录，安装脚本按设计改装进项目的 `.agents/skills`，下载的文件夹也删掉了，约一分钟。之后两家都在自带的浏览器面板里打开了画板；用鼠标在面板里画了草图、点"交给 Agent"，两家都读对了。Antigravity 的浏览器第一次操作画板地址前会问一次。Codex 的面板只有约 320 像素宽：顶部几排按钮叠在一起、"交给 Agent"按钮看不到，这两处已修好，并在那个面板里复查过。DeepSeek Harness 需要用户批准一次：它的沙箱里跑不了 Git，于是请用户同意把下载这一条命令放到沙箱外执行。批准之后它装进了项目（它的沙箱同样不让写主目录），下载的文件夹也删掉了。它没有自带的浏览器面板，画板开在系统浏览器里；草图是在另一个浏览器里打开同一个地址画的。这一步测出一个真问题：主目录只读时画板存不了草稿，"交给 Agent"会悄悄退化成下载图片，而 Agent 还在那边等。两头都修了（草稿改存到项目的 `.drawprompt/home`；存草稿失败不再把交接关掉），并在那个沙箱里复查过：它读对了草图，还在画板上回画了一张地图。新版本推到 GitHub 之后，又用 GitHub 地址把那句话走了一次：在 Antigravity 的命令行里、一个空文件夹中，skill 装进了项目，下载的文件夹删掉了，装好的文件和本仓库一致。Codex 和 DeepSeek Harness 还没有用 GitHub 地址走过。真正从文件管理器拖文件进来仍然没试过。
- **上面的新手步骤：** 方法一在 Windows 的 Edge 里照着走过一遍，画板是直接从磁盘上的仓库副本打开的。方法二里，安装脚本和画板是用命令行直接运行验证的。没试过：Firefox 和 Safari 直接打开文件、Mac，以及一个全新的 agent 从那句安装的话开始走完全程。
- **自动测试（每次推送都跑）：** `npm test` 有 30 多项测试，不装任何依赖。覆盖画板程序（页面、接口防护、草稿、交接、共享画板、收件箱、子地图、提问等待、主目录只读）、安装脚本（在假的主目录里装、重装、卸载时保留草稿、只读主目录、拒绝覆盖别人的文件夹），以及在真的无界面 Chrome / Edge 里用鼠标键盘操作：画方框写字交给 Agent、存草稿失败时照样交接、320 像素宽的面板、五种语言、每个按钮在每种语言下都有读屏软件能念的名字、深色模式（交给 Agent 的图仍是浅色）、331 个节点的大地图（在作者的电脑上平移时 95% 的帧在 17 毫秒内）。GitHub 在 Windows、macOS、Linux 上，用 Node 18 和 24 各跑一遍。
- **不丢东西（0.3.0）：** 两个无界面浏览器在同一个半秒里改同一张地图、两边改同一处文字、画板关着时其中一个接着画、浏览器和磁盘都拒绝保存、同一秒用同一个名字交四次（都是自动测试）；把两个版本合在一起的逻辑另外用随机改动跑了两万轮。没试过：真的把磁盘或浏览器塞满（拒绝保存是模拟的）、两台真实设备走 `--lan`。
- **还没试过：** 语音输入、真实的触屏和手写笔、真实平板走 `--lan`、「打开文件」按钮、真的读屏软件（NVDA、旁白）；macOS 和 Linux 上只有自动测试，还没有人手动用过。
- **翻译：** 日本語、한국어、Español 是 Claude 翻译的，又让 Claude 逐条自查改过一轮（语法、用词统一、机翻腔），但没有母语者校对过，欢迎纠正。

</details>

<a id="customize"></a>

## 🔧 想自己改、接着开发

想改画板的样子、加功能、加一种语言，直接用大白话让你的 Agent 帮你改就行。让它先读 [CONTRIBUTING.md](CONTRIBUTING.md)：里面写着这个项目守的规矩（零依赖、五种语言都要有、不丢东西、默认不外传）。每个设计决定和背后的原因记在 [docs/claude/decisions.md](docs/claude/decisions.md)。

## 💻 开发

<details>
<summary>展开看详细说明</summary>

```bash
npm test
node tools/check-i18n.mjs
```

`npm test` 只用 Node 自带的测试工具，不装任何依赖；浏览器测试需要电脑上有 Chrome 或 Edge。`check-i18n` 列出哪种语言漏了哪些词。

**它是怎么工作的**

```
Agent ──运行──▶ drawprompt.mjs ──打开──▶ 浏览器里的画板（127.0.0.1）
                     ▲                          │ 自动保存草稿
                     │                          ▼
   stdout: 图片路径 + 文字   ◀── 交给 Agent ── ~/.drawprompt/drafts
   项目/.drawprompt/<时间>/sketch.png · sketch.md · scene.json
```

脚本会一直等到你点 **交给 Agent**，然后把结果打印出来并退出，所以 Agent 不需要反复查询。

画板本身是一个很小的后台进程，每个项目一个，Agent 第一次用它时启动。这样地图才能在两次提问之间一直开着。它只监听 `127.0.0.1`，把项目的地图记在 `.drawprompt/atlas.json` 里，连续八小时没有浏览器也没有 Agent 连着就自己退出。想现在就关掉，用 `--stop` 运行脚本（草稿和地图都会保留）。`--viz off` 回到原来的方式：画板只为一个问题打开，交图后关闭（已经开着的那块会留到 `--stop`）。这个进程不会占住你的项目文件夹：它开着的时候照样可以给文件夹改名或挪地方，之后画板会在半分钟内自己关掉。

[skills/drawprompt/SKILL.md](skills/drawprompt/SKILL.md) 是给 Agent 读的说明。`node skills/drawprompt/scripts/drawprompt.mjs --help` 列出全部选项。

**加一种语言：** 在 `skills/drawprompt/app/index.html` 的 `I18N` 里复制一份 `en`，改成你的语言代码，然后翻译。漏掉的词会自动显示英文。

**README 里的图和动图** 由 [tools/media](tools/media) 里的脚本从真实画板录制，放在 `media` 分支上，不进主分支。

</details>

<a id="thanks"></a>

## 🙏 鸣谢

DrawPrompt 能做出来，离不开这些工具、开源项目和创作者。

特别感谢 **Anthropic Claude / Claude Code**：DrawPrompt 的代码、测试、录屏素材和文档，都是和 Claude 一起做的。

| 感谢对象 | 对项目的帮助 |
|---|---|
| **[Excalidraw](https://github.com/excalidraw/excalidraw)** | 手绘质感的参考。 |
| **[tldraw](https://github.com/tldraw/tldraw)** | “画出来，再让 AI 去做”的思路。 |
| **[agent-canvas](https://github.com/WHQ25/agent-canvas)** 这类让 agent 往画布上画图的 skill | 启发。DrawPrompt 主要走反方向：人画给 agent 看，并把图翻译成文字。 |
| **Agent Skills**（带 `SKILL.md` 的文件夹） | 一个文件夹就能装进各家 agent。 |
| **Codex、Antigravity、DeepSeek Harness** | 在它们的桌面应用和命令行里测过安装和使用，几个真问题就是这样发现的。 |
| **Node.js、Chromium / Microsoft Edge** | 运行环境。自动测试和录屏用的是浏览器自带的调试接口和视频编码器，不用另装工具。 |

代码是独立实现，没有第三方依赖。

也感谢愿意试用 DrawPrompt、报告问题、分享想法的人。想帮忙？见 [CONTRIBUTING.md](CONTRIBUTING.md)。翻译纠错、在没试过的系统上试一试，都很欢迎。

[MIT 许可](LICENSE)。
