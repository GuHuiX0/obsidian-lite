---
tags:
  - project/obsidian-lite
aliases:
  - Architecture Spec
---

# Architecture

返回 [[Welcome]] 或查看 [[Math & Tables]]。

## Storage Design

- 笔记全部以 UTF-8 `.md` 文件形式存储于 Vault 目录中。
- 元数据（`headings`、`aliases`、`tags`、`outgoingLinks`）仅在内存中索引，不落地任何 SQLite / JSON 数据库。
- 写入时先写同目录临时文件再 `rename`，避免意外中断导致原文件截断。

## Windows Font Clarity

- 锁死 100% WebView zoom 与 `Per-Monitor DPI v2` 支持。
- 编辑区域禁用半透明、`backdrop-filter` 与 GPU `transform`，保证 ClearType subpixel antialiasing 全程生效。

#project/obsidian-lite
