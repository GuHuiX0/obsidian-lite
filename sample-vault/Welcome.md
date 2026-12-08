---
title: Welcome to Obsidian Lite
tags:
  - guide/quickstart
  - overview
aliases:
  - 欢迎页
  - Home
status: ready
---

# Welcome to Obsidian Lite

这是一个面向 Windows 11 的极简 Markdown 桌面笔记工具，专注于 **清晰字体渲染**、**流畅文件交互**、**Live Preview** 与 **纯文件可靠性**。

## 核心排版与语法示例

支持 **粗体 (Bold)**、*斜体 (Italic)*、~~删除线 (Strikethrough)~~、==高亮文本 (Highlight)== 以及 `inline code` 片段。

### 任务清单（可点击切换）

- [x] 左侧树形目录支持 `.md` 文件浏览与子文件夹折叠
- [x] 右键菜单：新建笔记、新建文件夹、重命名、移入 Recycle Bin
- [ ] 点击尝试切换这个 checkbox，观察 `.md` 源码实时变化
- [ ] 使用 `Ctrl+O` 打开 Quick Switcher 快速跳转笔记

> [!NOTE]
> 所有笔记都直接保存在本地磁盘的 `.md` 文件中，保存采用 atomic write 策略，没有任何隐藏数据库。

## Wiki Links 与 Tag 联动

- 前往公式与表格演示：[[Math & Tables]]
- 跳转到子目录标题并自定义显示名称：[[Projects/Architecture#Storage Design|架构说明]]
- 未创建的目标笔记（点击即可自动新建）：[[待办想法]]
- 内联嵌套标签示例：#guide/quickstart #workflow/notes

## 本地图片内联预览

Wiki embed 语法（`![[diagram.svg]]`）：

![[diagram.svg]]

标准相对路径图片语法（`![架构图](assets/diagram.svg)`）：

![架构图](assets/diagram.svg)

---

*Tip: 按 `Ctrl+E` 可随时在 Live Preview 与 Source Mode 之间切换。*
