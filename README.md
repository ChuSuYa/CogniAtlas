# 知域 · CogniAtlas

**跨学科视觉认知知识库桌面应用** · **Cross-Domain Visual Knowledge Library Desktop App**

> Built with **Tauri v2 · React 19 · TypeScript · Three.js (WebGL2) · Canvas 2D Motion Engine**

[![License: MIT](https://img.shields.io/badge/License-MIT-3ddc97.svg)](LICENSE)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-24C8DB.svg)](https://v2.tauri.app/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6.svg)](https://www.typescriptlang.org/)

---

## 简介 | Overview

**知域（CogniAtlas）** 是一款面向个人查阅与跨领域探索的离线优先视觉知识库桌面应用。它将不同行业的专业术语与底层原理组织为**任意深度的递归知识星海**，并为每一张概念卡片配以**确定性动图原理演绎、跨领域类比、分步拆解与权威文献链接**。

**CogniAtlas** is a local-first, cross-industry visual knowledge library packaged as a native desktop app. It organizes fine-grained concepts across disciplines into an **arbitrary-depth recursive 3D Star Sea**, pairing every concept card with a **deterministic procedural motion diagram, cross-domain analogy, step-by-step breakdown, and authoritative references**.

---

## 核心特性 | Key Features

- **零重力 3D 知域星海（Zero-G Interactive 3D Star Sea）**
  - 单一 WebGL2 渲染舞台：流体雾场背景 + 自由悬浮、可真实弹性碰撞的 3D 晶体节点，支持光标滑过激起动量、抓取拖拽抛掷碰撞与星尘飞溅，辅以流星光带指针与微弱谐音音效反馈。
- **任意深度递归分层架构（Arbitrary-Depth Recursive Taxonomy）**
  - 内置 **10 大一级学科 → 203 个递归分层节点（最深 5 层）→ 24 份双语知识包（180 张细粒度双语动图概念卡片）**，涵盖计算机科学（Java / Spring / 分布式流计算 / 前端 / AI）、影视与视听艺术、3D 建模与 CG、设计与建筑、物理与天文、生命科学与医学、化学与材料、机械控制、金融经济、心理认知、法律与哲学等。
- **确定性动图引擎与 GIF 导出（Deterministic Motion Diagrams & GIF89a Export）**
  - 内置 15 个精绘 Hero 动图场景与 10 套参数化通用模板，所有帧均由 `t ∈ [0, 1]` 纯函数确定性绘制；支持阶段同步拖拽播放，以及在 Web Worker 中离线导出高清 GIF89a 动图。
- **悬浮全域实时搜索与全局 `Esc` 逐级返回（Floating Omni-Search & Universal `Esc` Ascension）**
  - 按 `Ctrl+K`、`/` 或点击顶栏「全域搜索」唤出悬浮搜索面板，支持中文、英文、全拼、拼音首字母、模糊容错匹配、3D 星海祖先路径实时高亮与动态预览；在任意弹层或层级按 `Esc` 均可逐级平滑返回直至顶层星海。
- **纯正中英双语 & 深浅双主题（Bilingual & Dual Themes）**
  - 全局一键切换纯中文 / 纯英文界面与动图标签；支持影院级暗场（Dark）与典藏宣纸（Light，WCAG ≥ 4.5:1 对比度）双主题。
- **本地优先个人知识库与自定义知识包（Local-First & Custom `.kpack.json`）**
  - 个人收藏、笔记、导入的自定义知识包均存储在本地系统应用数据目录（AppData），不依赖云端，支持一键 JSON 备份/恢复与导入自定义 `.kpack.json` 扩展知识库。

---

## 技术栈 | Tech Stack

| Layer | Technologies |
| --- | --- |
| Desktop Shell | [Tauri v2](https://v2.tauri.app/) (Rust), `tauri-plugin-fs`, `tauri-plugin-dialog`, `tauri-plugin-opener` |
| Frontend & State | React 19, TypeScript 5.8, Vite 6, Zustand 5, Zod 3 |
| 3D & Shaders | Three.js, `postprocessing` (WebGL2 Single Stage, custom GLSL fluid & crystal shaders, GPU meteor ribbon) |
| Motion & Search | Deterministic Canvas 2D Engine, `gifenc` (Web Worker GIF89a export), `pinyin-pro` |
| Testing | Vitest 3 (taxonomy, motion determinism across 3,600 renders, GIF binary structure, i18n purity, regression) |

---

## 项目结构 | Project Structure

```text
CogniAtlas/
├── content/
│   ├── taxonomy.json          # 10 disciplines / 203 recursive nodes (schema v2)
│   └── packs/*.kpack.json     # 24 built-in bilingual knowledge packs (180 cards)
├── src/
│   ├── app/                   # Store, i18n dictionaries, pure navigation router
│   ├── audio/                 # Procedural pentatonic Web Audio sound engine
│   ├── content/               # Zod schemas, recursive tree builder, Omni-Search & Pinyin indexer
│   ├── motion/                # Deterministic Canvas 2D engine, 15 hero scenes, 10 templates, GIF Worker
│   ├── native/                # Tauri v2 IPC / local filesystem bridge (with web fallback)
│   ├── stage/                 # Single WebGL2 stage: zero-G collidable crystals, fluid mist, meteor trail
│   ├── styles/                # Theme tokens (dark/light) & unified typography
│   └── ui/                    # TitleBar, StarSea, OmniSearch, AtlasDirectory, DomainView, Theater, MyAtlas
├── src-tauri/                 # Rust Tauri v2 native shell, capabilities & window config
├── scripts/                   # Content schema validator & reference link checker
└── tests/                     # Vitest automated verification suites
```

---

## 快速开始 | Getting Started

### 环境要求 | Prerequisites

- **Node.js** `>= 20` & **pnpm** `>= 9`
- **Rust** (stable toolchain) & system prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/) (only required for native desktop builds)

### 安装与运行 | Install & Run

```bash
# 1. Install dependencies
pnpm install

# 2. Run web development preview (http://localhost:1420)
pnpm dev

# 3. Validate recursive taxonomy & all 24 knowledge packs
pnpm run validate

# 4. Run typecheck & automated test suite
pnpm run typecheck
pnpm test

# 5. Run native Tauri desktop app in dev mode
pnpm tauri dev

# 6. Build Windows desktop executable & NSIS installer
pnpm tauri build
```

---

## 自定义知识包 | Custom Knowledge Packs (`.kpack.json`)

你可以在应用中通过「**我的 → 知识包管理 → 导入知识包**」导入符合 [`src/content/schema.ts`](src/content/schema.ts) 规范的 `.kpack.json` 文件，将任意垂直领域的新节点与双语动图卡片挂载到现有星海树中，无需重新编译应用。

You can extend CogniAtlas at runtime without rebuilding by importing any `.kpack.json` pack matching [`src/content/schema.ts`](src/content/schema.ts) from **My Library → Knowledge Packs → Import Pack**.

---

## 开源协议 | License

本项目基于 [MIT License](LICENSE) 开源。
