# Obsidian Lite

面向 Windows 11 的极简 Markdown 桌面笔记应用，基于 `Electron` + `React` + `TypeScript` + `CodeMirror 6` 构建，并经过极限精简，去除所有非必要第三方依赖：

- **零冗余依赖**：构建采用原生 `esbuild` 脚本，测试采用 Node.js 内置 `node:test`，图标、frontmatter YAML 解析与代码块 syntax highlighting 均为内置纯 TS 实现（移除了 `electron-vite`、`vite`、`vitest`、`electron-builder`、`lucide-react`、`yaml` 与 `@codemirror/language-data`）。
- **文件管理与交互流畅感**：Obsidian 风格左侧树形文件浏览器，支持子文件夹展开/折叠、当前打开笔记高亮与自动定位、inline 新建与重命名、键盘导航（方向键 / `Enter` / `F2` / `Delete`）、右键菜单、系统 `Recycle Bin` 安全删除、以及 Obsidian 风格 **Vault Switcher**（切换最近 Vault / 打开文件夹 / 一键新建空 Vault）。
- **中英双语界面**：右上角设置面板支持实时切换 **中文 (简体)** / **English** 界面语言并持久化保存。
- **CodeMirror 6 Live Preview**：支持标题（H1–H6）、粗体/斜体/删除线/高亮（`==...==`）、行内代码、代码块（语言标签、语法高亮与一键 Copy）、引用块、分割线、可点击切换的 task `checkbox`（`- [ ]` / `- [x]`）、GFM `table` 预览与单元格定位、Inline/Display `KaTeX` 数学公式、本地图片内联预览（`![[img.png]]` 与 `![alt](path)`）、以及可折叠 `YAML frontmatter` Properties 卡片。支持中文 `IME composition` 保护与 `Source Mode` 一键切换。
- **Wiki Links & Tags**：内存级实时索引（无 database），支持 `[[Note]]` / `[[Note#Heading|Alias]]` 跳转与自动新建、`[[` 与 `#` `autocomplete`、右侧底部 `Linked mentions` backlinks 面板、重命名自动同步全库 `[[wiki link]]`、以及左侧嵌套 `#tag` 面板与点击过滤。
- **数据可靠性与 Windows ClearType 渲染**：保存采用 `atomic write`（同目录临时文件 + `rename`）与 `SHA-256` 外部修改冲突保护；禁用会导致 `ClearType` 退化的半透明、`backdrop-filter` 与编辑器 `transform`，并锁定 100% WebView zoom 与 `Per-Monitor DPI` 支持。

### 刻意不包含的功能

- 无知识图谱、插件系统、主题市场、Canvas、看板、每日笔记
- 无云同步、账户登录、SQLite / 外部 database（磁盘上只有纯 `.md` 文件与附件）

---

## 快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl+O` | 打开 Quick Switcher（搜索笔记名、路径或 `alias`，支持回车新建） |
| `Ctrl+Shift+O` | 打开 Vault Switcher（切换 / 新建 Vault） |
| `Ctrl+E` | 切换 `Live Preview` / `Source Mode` |
| `Ctrl+S` | 立即保存当前笔记（默认也会在停止输入 600ms 后自动保存） |
| `Ctrl+N` | 在左侧文件树新建笔记 |
| `Ctrl+\` | 显示 / 隐藏左侧边栏 |
| `Ctrl+F` | 在当前笔记内查找 / 替换 |
| `Alt+Left` / `Alt+Right` | 笔记浏览历史后退 / 前进 |
| `F2` / `Delete` | 文件树聚焦时重命名 / 移入系统 `Recycle Bin` |

---

## 打包源码（在开发机执行）

当部署机不能直接拷贝 `.exe` 时，在开发机运行以下命令打包纯源码压缩包：

```powershell
pnpm pack:source
```

该命令会生成 `obsidian-lite-source.zip`，自动排除 `node_modules/`、`out/`、`dist/`、`.git/`、`*.zip` 和 `*.exe`。

---

## Windows 11 部署机源码运行指南

> 项目全部依赖均为纯 JS/TS 或官方预编译 binary（`esbuild` / `Electron`），无 `node-gyp` 或 C++ native addon，不依赖 Visual Studio Build Tools。

1. 将 `obsidian-lite-source.zip` 拷贝到 Windows 11 部署机并解压，进入项目目录。
2. 安装依赖（国内或内网镜像建议设置 `ELECTRON_MIRROR`）：

```powershell
$env:ELECTRON_MIRROR = "https://npmmirror.com/mirrors/electron/"
pnpm install
# 注：Electron 45 将二进制下载移至独立命令，若 node_modules/electron/dist 不存在请执行：
pnpm exec install-electron
```

> 若部署机使用 `npm` 而非 `pnpm`，可执行 `npm install` 后运行 `npx install-electron`。

3. 构建并启动应用：

```powershell
pnpm build
pnpm start
```

也可以直接指定启动时打开的 Vault 目录（例如自带示例库）：

```powershell
pnpm start -- --vault=.\sample-vault
```

4. （可选）在桌面创建带定制图标的快捷方式，之后即可直接双击启动而无需打开命令行：

```powershell
pnpm run create-shortcut
# 若使用 npm：npm run create-shortcut
```

---

## Windows 与 RDP 字体清晰度说明

- 应用已强制 `high-dpi-support=1` 并锁定 `zoomFactor=1`，防止 fractional DPI scaling 下字体发虚。
- 可点击右上角设置按钮切换三套 Windows 高清晰度字体方案：`Segoe UI + 微软雅黑 UI`、`微软雅黑 UI 优先`、`Cascadia Mono / Consolas`，并以整数 `px` 调节正文字号。
- 若通过 **RDP** 连接部署机，建议在远程桌面客户端「体验 (Experience)」设置中勾选 **Font smoothing（字体平滑）**，并在 Windows 系统中保持 **ClearType** 开启。
