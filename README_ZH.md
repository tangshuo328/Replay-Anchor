<div align="center">

<img src="docs/assets/hero-shishuo.jpg" alt="句读Dou · ReplyAnchor — 韩愈《师说》" width="540" />

# 句读Dou · ReplyAnchor

**不必全盘接受，逐句定义你想要的答案。**  
*「句读之不知，惑之不解」—— 开源的个人 AI 偏好交互层（Human-in-the-Loop Preference Layer）*

[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-111319?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![MCP Apps](https://img.shields.io/badge/MCP%20Apps-SEP--1865-3B5BDB?style=flat-square)](packages/mcp-app)
[![Platforms](https://img.shields.io/badge/全生态适配-10%20大网页%20%2B%20软件内%20MCP-059669?style=flat-square)](#全平台适配矩阵)
[![Release](https://img.shields.io/badge/Version-v2.1.0-6366F1?style=flat-square)](../../releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-0F172A?style=flat-square)](LICENSE)

[English](README.md) · [简体中文](README_ZH.md)

</div>

---

> **每一次反馈，都让 AI 更懂你。**  
> **句读Dou · ReplyAnchor** 是一套开源的个人 AI 偏好交互层：把 AI 的长回答拆解到每一个分句与词语，用矿石色标进行 1–5 分评价或免评分批量直选，实时把你的判断锚定进下一轮生成上下文；同时沉淀本地高质量偏好数据（JSONL）。

## 两种形态，覆盖网页与桌面软件

| 形态 | 适用场景 | 核心体验 |
| --- | --- | --- |
| **1. 浏览器扩展 & 独立桌面窗口 (PWA)** (`src/`) | **ChatGPT / Claude / DeepSeek / Gemini / Kimi / 豆包 / 通义千问 / Grok / Perplexity / 腾讯元宝** | 直接在 AI 回答正文原地矿石色标高亮，实时同步写入底部输入框、零像素防乱跳；配合 **Edge / Chrome「将站点安装为桌面应用」**，即可获得独立桌面软件窗口 + 原生句读体验。 |
| **2. 软件内 MCP App + Skill 插件** (`packages/mcp-app/`) | **Antigravity / Claude Desktop / VS Code**（遵循开源 MCP Apps / SEP-1865 标准） | 直接长在 AI 软件右侧边栏的「句读Dou 审阅台」：**双下拉框毫秒级切换全部历史对话与任意轮次回答**、`Ctrl+V` 即刻拆解、自动附带下一轮上下文（`updateModelContext`）与一键触发下一轮生成（`sendMessage`）。 |

## 界面预览

<p align="center">
  <img src="docs/assets/demo-rate.png" alt="句读Dou · ReplyAnchor 页内逐句批注与实时同步效果" width="76%" />
  &nbsp;&nbsp;
  <img src="docs/assets/popup.png" alt="句读Dou · ReplyAnchor 扩展控制面板" width="21%" />
</p>

## 核心特性

- **全形式无死角拆解**：支持正文段落、标题、多级列表、表格、代码块、任务进度卡片、图文分镜卡片，乃至 ChatGPT 内嵌可编辑 Canvas 文档卡片。
- **细粒度分句 + 任意划词微调**：
  - 默认按 **逗号 / 分号 / 冒号 / 句号 / 换行** 精准分句（支持一键切换「按整句」）。
  - 单击即选整段分句；左键拖选可对**单个词语或任意半句话**独立打分，或点 **`✂ 取消此部分标记`** 从已染色句子中精准抠除局部文字。
- **1–5 分矿石色标体系（错 → 对）**：
  - `1 分` 朱砂绯 — 完全不符合 / 错误
  - `2 分` 赭石暖橘 — 不太符合 / 偏弱
  - `3 分` 香槟琥珀 — 一般 / 尚可
  - `4 分` 天青雅绿 — 符合 / 认可
  - `5 分` 石青翠碧 — 完全符合 / 很喜欢
  - 未打分的句子保持正常白底黑字，自动告知模型「未提及部分视为正常」。
- **双模式随心切换**：
  - **评分批注模式**：在每句引用后附带明确分值与偏好指令。
  - **直选带入模式（免评分批量多选）**：不弹评分框，点哪句直接普鲁士蓝高亮并自动多选带入，末尾默认附上认可与保留说明。
- **永久填色 · 零 DOM 侵入**：基于浏览器原生 CSS Custom Highlight API 渲染，关闭拆解栏甚至 `F5` 刷新后自动从本地 IndexedDB 恢复填色。
- **一键导出偏好数据集（JSONL）**：自动整理标准 DPO / RLHF 偏好对。

## 全平台适配矩阵

| 平台 | 厂商 | 适配域名 |
| --- | --- | --- |
| **ChatGPT** | OpenAI | `chatgpt.com`, `chat.openai.com` |
| **Claude** | Anthropic | `claude.ai` |
| **DeepSeek** | 深度求索 | `chat.deepseek.com` |
| **Gemini** | Google | `gemini.google.com` |
| **Kimi** | 月之暗面 | `kimi.com`, `www.kimi.com`, `kimi.moonshot.cn` |
| **豆包 (Doubao)** | 字节跳动 | `www.doubao.com`, `doubao.com` |
| **通义千问 (Qwen)** | 阿里云 | `chat.qwen.ai`, `tongyi.aliyun.com`, `qianwen.aliyun.com` |
| **Grok** | xAI | `grok.com` |
| **Perplexity** | Perplexity | `www.perplexity.ai`, `perplexity.ai` |
| **腾讯元宝 (Yuanbao)** | 腾讯 | `yuanbao.tencent.com` |

---

## 安装指南（两套形态均支持一键落地）

### 1. 浏览器扩展（Chrome / Edge / Brave / Arc）

**方式一：下载预编译 Release 包（推荐）**
1. 前往 [GitHub Releases](../../releases) 下载最新 `replyanchor-*-chrome.zip` 并解压。
2. 在浏览器地址栏打开 `chrome://extensions`（或 `edge://extensions`），开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择解压后的文件夹。
4. 回到任意已适配的 AI 对话页面按 **F5 刷新**，点回答下方的 **`✦ 拆解`** 或右上角图标即可使用。

**方式二：从源码本地构建**
```bash
git clone https://github.com/tangshuo328/Replay-Anchor.git
cd Replay-Anchor
npm install
npm run build
```
构建产物位于 `.output/chrome-mv3`，在浏览器扩展页加载该目录即可。

> **桌面独立窗口技巧（像原生软件一样用 ChatGPT / Claude）**：  
> 官方封闭桌面端不开放扩展接口；如果你想在独立桌面窗口里使用句读，只需在 Edge / Chrome 打开 `chatgpt.com` → 右上角菜单 → **应用 → 将此站点作为应用安装**，即可拥有独立任务栏窗口 + 完整句读原生高亮体验。

### 2. 软件内 MCP App + Skill 插件（Antigravity / Claude Desktop / VS Code）

**Antigravity 一条命令安装（全自动配置侧边栏与技能）：**

- **Windows (PowerShell)：**
  ```powershell
  git clone https://github.com/tangshuo328/Replay-Anchor.git
  cd Replay-Anchor
  .\scripts\install-antigravity.ps1
  ```
- **macOS / Linux：**
  ```bash
  git clone https://github.com/tangshuo328/Replay-Anchor.git
  cd Replay-Anchor
  bash ./scripts/install-antigravity.sh
  ```

安装完后，直接在 Antigravity 右侧边栏 **`+` 菜单** 或左侧栏点开 **「句读Dou · ReplyAnchor」** 即可体验：
- 顶部左侧下拉框秒选**全部历史对话**（自动读取真实标题）；
- 顶部右侧下拉框秒选该对话中的**任意一轮历史回答**；
- 点 **`↻ 同步`** 毫秒级拉取当前对话最新回答；任意空白处按 **`Ctrl+V`** 瞬间粘贴拆解。

更多宿主（Claude Desktop / VS Code）接入方式详见 [`packages/mcp-app/README.md`](packages/mcp-app/README.md)。

## 隐私与开源协议

- **100% 本地运行**：无后端服务器、无遥测上报、无需 API Key，数据完全留在本地设备。
- 基于 [MIT License](LICENSE) 开源。
