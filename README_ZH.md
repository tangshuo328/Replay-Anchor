<div align="center">

<img src="public/icon/128.png" alt="句读Dou ReplyAnchor Logo" width="84" height="84" />

# 句读Dou · ReplyAnchor

**不必全盘接受，逐句定义你想要的答案。**  
*Your AI. Your Judgment. — 开源的个人 AI 偏好交互层（Human-in-the-Loop Preference Layer）*

[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-111319?style=flat-square&logo=googlechrome&logoColor=white)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3B5BDB?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![WXT](https://img.shields.io/badge/Built%20with-WXT-0F172A?style=flat-square)](https://wxt.dev/)
[![Platforms](https://img.shields.io/badge/已适配平台-10%20大主流%20AI-059669?style=flat-square)](#全平台适配矩阵)
[![License: MIT](https://img.shields.io/badge/License-MIT-6366F1?style=flat-square)](LICENSE)

[English](README.md) · [简体中文](README_ZH.md)

</div>

---

> **每一次反馈，都让 AI 更懂你。**  
> **Anchor** 意为「锚点」——将你认可的回答逐句固定下来，成为下一轮生成的上下文依据；将偏离预期的表述精确标出，引导模型即时纠偏。第一版无需改动模型参数，直接通过实时偏好上下文改善下一轮回答；同时在本地沉淀高质量偏好数据，为未来个人模型微调与跨模型记忆打下基础。

## 界面预览

<p align="center">
  <img src="docs/assets/demo-rate.png" alt="句读Dou · ReplyAnchor 页内逐句批注与实时同步效果" width="76%" />
  &nbsp;&nbsp;
  <img src="docs/assets/popup.png" alt="句读Dou · ReplyAnchor 扩展控制面板" width="21%" />
</p>

## 核心特性

- **全形式无死角拆解**：支持正文段落、标题、多级列表、表格、代码块、任务进度卡片、图文分镜卡片，甚至 ChatGPT 内嵌可编辑 Canvas 文档卡片，不再漏拆或「点不动」。
- **细粒度分句 + 任意划词微调**：
  - 默认按 **逗号 / 分号 / 冒号 / 句号 / 换行** 精准分句（支持一键切换「按整句」）。
  - 单击即选整段分句；左键拖选可对**单个词语或任意半句话**独立打分，或点 **`✂ 取消此部分标记`** 从已染色句子中精准抠除局部文字。
- **1–5 分矿石色标体系（错 → 对）**：
  - `1 分` 朱砂绯 — 完全不符合 / 错误
  - `2 分` 赭石暖橘 — 不太符合 / 偏弱
  - `3 分` 香槟琥珀 — 一般 / 尚可
  - `4 分` 天青雅绿 — 符合 / 认可
  - `5 分` 石青翠碧 — 完全符合 / 很喜欢
  - 未打分的句子保持正常白底黑字，并自动向模型声明「未提及部分视为正常」。
- **永久填色 · 零 DOM 侵入**：基于浏览器原生 CSS Custom Highlight API 渲染高亮，关闭拆解栏、滚动页面、甚至按 `F5` 刷新网页后仍从本地 IndexedDB 自动恢复颜色，不破坏原网站任何交互。
- **双模式随心切换**：
  - **评分批注模式**：在每句引用后自动附带分值与偏好指令，让模型清晰理解哪些该延续、哪些要修正。
  - **直选带入模式（免评分批量多选）**：不弹评分框，点哪句直接普鲁士蓝高亮并自动多选带入输入框，末尾默认附上明确的认可与保留说明。
- **实时写入底部输入框 · 0 像素防乱跳**：增选、改分、取消或局部抠除均实时原地更新底部对话框，绝不重复粘贴，完整保留你下面自己写的问题，并锁定页面滚动位置防止乱跳。
- **一键导出偏好数据集（JSONL）**：将同一问题下的高分（4–5）与低分（1–2）自动整理为标准 DPO / RLHF 偏好对。

## 全平台适配矩阵

内置 **10 大海内外主流 AI 对话平台**，插件弹窗内采用精致的固定高度滚动列表管理：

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

## 安装指南

### 方式一：下载预编译包（推荐）
1. 前往 [GitHub Releases](../../releases) 下载最新 `replyanchor-*-chrome.zip` 并解压。
2. 在 Chrome / Edge 地址栏打开 `chrome://extensions`（或 `edge://extensions`），开启右上角 **开发者模式**。
3. 点击 **加载已解压的扩展程序**，选择解压后的文件夹。
4. 回到任意已适配的 AI 对话页面按 **F5 刷新**，点击回答下方的 **`✦ 拆解`** 或浏览器右上角 **句读Dou图标** 即可开始使用。

### 方式二：从源码本地构建
```bash
git clone https://github.com/tangshuo328/Replay-Anchor.git
cd replyanchor
npm install
npm run build
```
构建产物位于 `.output/chrome-mv3`，在浏览器扩展页加载该目录即可。

## 快捷键

在「评分批注」模式下选中分句时：

| 按键 | 功能 |
| --- | --- |
| `1` – `5` | 快速打 1–5 分（再按同一分值取消标记） |
| `←` / `→` | 切换上一句 / 下一句 |
| `Backspace` / `Delete` | 清除当前选中片段标记 |
| `Esc` | 关闭评分卡 / 退出拆解模式 |

## 隐私与安全声明

- **100% 本地运行**：无后端服务器、无遥测上报、无需注册登录、无需填写任何 API Key。
- **本地数据主权**：所有批注与偏好记录仅保存在你本地浏览器的 IndexedDB 与 `chrome.storage.local` 中。

## 开源路线图

- [x] 全元素全文拆解（含内嵌可编辑卡片、进度卡片、表格、代码块）
- [x] 1–5 分矿石色标永久填色 + 本地持久化恢复
- [x] 评分批注 & 免评分直选双模式 + 实时原地同步底部输入框
- [x] 10 大主流 AI 网页平台全适配
- [x] 一键导出标准 `.jsonl` 偏好数据集
- [ ] 个人长期偏好记忆档案（跨会话自动注入）
- [ ] 跨模型偏好同步与 System Prompt 蒸馏导出
- [ ] 上架 Chrome Web Store / Edge Add-ons 官方商店

## 参与贡献

欢迎提交 Issue、PR 或新增平台适配器！详见 [CONTRIBUTING.md](CONTRIBUTING.md)。

## 开源协议

本项目基于 [MIT License](LICENSE) 开源。
