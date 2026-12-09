import type { UILanguage } from '@shared/types'

export interface AppMessages {
  loadingVault: string
  saveBadge: {
    saving: string
    dirty: string
    conflict: string
    saved: string
  }
  titleBar: {
    toggleSidebar: string
    back: string
    forward: string
    toggleMode: string
    livePreview: string
    sourceMode: string
    quickSwitcher: string
    settings: string
    minimize: string
    restore: string
    maximize: string
    close: string
  }
  sidebar: {
    filesTab: string
    tagsTab: (count: number) => string
    noVault: string
    manageVaults: string
  }
  fileTree: {
    newNote: string
    newFolder: string
    collapseAll: string
    sortAsc: string
    sortDesc: string
    sortMtime: string
    emptyHint: string
    defaultNoteName: string
    defaultFolderName: string
    invalidName: string
    createFailed: string
    renameFailed: string
  }
  contextMenu: {
    newNote: string
    newFolder: string
    rename: string
    reveal: string
    delete: string
  }
  tagPane: {
    filterPlaceholder: string
    emptyVault: string
    noMatch: string
    noteCount: (count: number) => string
  }
  quickSwitcher: {
    placeholder: string
    vaultRoot: string
    createNote: (name: string) => string
    newNoteTag: string
    noMatch: string
  }
  backlinks: {
    header: (count: number) => string
    empty: string
    lineLabel: (line: number) => string
  }
  confirm: {
    cancel: string
    confirm: string
    deleteFolderTitle: string
    deleteNoteTitle: string
    deleteDesc: (relPath: string) => string
    deleteConfirm: string
  }
  conflict: {
    messagePrefix: string
    reloadDisk: string
    overwriteMine: string
  }
  emptyState: {
    hasVaultTitle: string
    noVaultTitle: string
    hasVaultDesc: string
    noVaultDesc: string
    newNote: string
    switchVault: string
    openVault: string
    createVault: string
    recentVaults: string
  }
  settings: {
    title: string
    language: string
    theme: string
    themeDark: string
    themeLight: string
    fontFamily: string
    fontSystem: string
    fontYahei: string
    fontMono: string
    fontSize: (px: number) => string
    editorMaxWidth: (px: number) => string
    autoUpdateLinks: string
  }
  vaultSwitcher: {
    title: string
    recentTitle: string
    noRecent: string
    currentBadge: string
    removeRecent: string
    openSectionTitle: string
    openSectionDesc: string
    openBtn: string
    createSectionTitle: string
    createSectionDesc: string
    vaultNameLabel: string
    vaultNamePlaceholder: string
    locationLabel: string
    locationPlaceholder: string
    browseBtn: string
    previewPrefix: string
    createBtn: string
    creatingBtn: string
    missingLocation: string
    invalidVaultName: string
  }
  toasts: {
    saveFailed: (err: string) => string
    openNoteFailed: (err: string) => string
    openVaultFailed: string
    createVaultFailed: string
    createdVault: (name: string) => string
    overwroteMine: string
    reloadedDisk: string
    cannotCreateNote: (target: string, reason: string) => string
    createNoteFailed: string
    createdNote: (relPath: string) => string
    renamedWithLinks: (count: number) => string
    deleteFailed: string
    movedToTrash: string
    invalidFilename: string
  }
  editor: {
    properties: (count: number) => string
    editYaml: string
    noProperties: string
    yamlError: (err: string) => string
    clickEditLatex: string
    unsupportedImg: (target: string) => string
    missingImg: (target: string) => string
    copy: string
    copied: string
    openWiki: (target: string) => string
    createWiki: (target: string) => string
    completionNoteCount: (count: number) => string
    completionAliasPrefix: (stem: string) => string
  }
}

const ZH_MESSAGES: AppMessages = {
  loadingVault: '正在加载 Vault...',
  saveBadge: {
    saving: '保存中...',
    dirty: '未保存',
    conflict: '存在冲突',
    saved: '已保存'
  },
  titleBar: {
    toggleSidebar: '切换侧边栏 (Ctrl+\\)',
    back: '后退 (Alt+Left)',
    forward: '前进 (Alt+Right)',
    toggleMode: '切换 Live Preview / Source Mode (Ctrl+E)',
    livePreview: 'Live Preview',
    sourceMode: 'Source',
    quickSwitcher: 'Quick Switcher (Ctrl+O)',
    settings: '设置',
    minimize: '最小化',
    restore: '还原',
    maximize: '最大化',
    close: '关闭'
  },
  sidebar: {
    filesTab: '文件',
    tagsTab: (count) => `标签 (${count})`,
    noVault: '未选择 Vault',
    manageVaults: '切换 / 新建'
  },
  fileTree: {
    newNote: '新建笔记',
    newFolder: '新建文件夹',
    collapseAll: '全部折叠',
    sortAsc: '排序：名称 A → Z',
    sortDesc: '排序：名称 Z → A',
    sortMtime: '排序：最近修改',
    emptyHint: '当前 Vault 暂无 .md 笔记，点击左上角新建或右键创建。',
    defaultNoteName: 'Untitled',
    defaultFolderName: 'New Folder',
    invalidName: '名称无效',
    createFailed: '创建失败',
    renameFailed: '重命名失败'
  },
  contextMenu: {
    newNote: '新建笔记',
    newFolder: '新建文件夹',
    rename: '重命名 (F2)',
    reveal: '在文件资源管理器中显示',
    delete: '删除 (移至回收站)'
  },
  tagPane: {
    filterPlaceholder: '过滤标签...',
    emptyVault: '当前 Vault 尚未包含 #tag',
    noMatch: '没有匹配的标签',
    noteCount: (count) => `${count} 篇`
  },
  quickSwitcher: {
    placeholder: '搜索笔记名称、路径或 alias... (Enter 打开或新建)',
    vaultRoot: 'Vault 根目录',
    createNote: (name) => `创建笔记: ${name}.md`,
    newNoteTag: '新建笔记',
    noMatch: '未找到匹配的笔记'
  },
  backlinks: {
    header: (count) => `Linked mentions (${count})`,
    empty: '暂无其他笔记引用当前页面',
    lineLabel: (line) => `Line ${line}`
  },
  confirm: {
    cancel: '取消',
    confirm: '确认',
    deleteFolderTitle: '删除文件夹？',
    deleteNoteTitle: '删除笔记？',
    deleteDesc: (relPath) => `将 "${relPath}" 移至系统 Recycle Bin（可在回收站恢复）。`,
    deleteConfirm: '移至回收站'
  },
  conflict: {
    messagePrefix: '在外部已被修改，直接保存会覆盖磁盘内容。',
    reloadDisk: '重新加载磁盘版本',
    overwriteMine: '覆盖为当前内容'
  },
  emptyState: {
    hasVaultTitle: '选择或新建一篇笔记',
    noVaultTitle: '打开或创建本地 Vault',
    hasVaultDesc: '从左侧文件树选择 .md 笔记，或使用 Ctrl+O 快速跳转、新建笔记。',
    noVaultDesc: '所有笔记均以标准 .md 文件保存在本地磁盘，无数据库、无云同步、开箱即写。',
    newNote: '新建笔记',
    switchVault: '切换 / 管理 Vault',
    openVault: '打开本地文件夹',
    createVault: '管理 / 新建 Vault',
    recentVaults: '最近打开的 Vault'
  },
  settings: {
    title: '外观与编辑器设置',
    language: '界面语言 / Language',
    theme: '主题模式',
    themeDark: 'Obsidian Dark',
    themeLight: 'Obsidian Light',
    fontFamily: '字体方案 (Windows 清晰度)',
    fontSystem: 'Segoe UI + 微软雅黑 UI',
    fontYahei: '微软雅黑 UI 优先',
    fontMono: 'Cascadia Mono / Consolas',
    fontSize: (px) => `正文字号 (${px}px)`,
    editorMaxWidth: (px) => `正文最大宽度 (${px}px)`,
    autoUpdateLinks: '重命名时同步更新 Wiki Link'
  },
  vaultSwitcher: {
    title: 'Vault 管理与切换',
    recentTitle: '最近使用的 Vault',
    noRecent: '暂无历史记录，请在右侧打开或新建一个 Vault。',
    currentBadge: '当前',
    removeRecent: '从列表移除',
    openSectionTitle: '打开已有文件夹作为 Vault',
    openSectionDesc: '选择磁盘上已有的笔记目录，立即扫描并载入所有 .md 文件。',
    openBtn: '打开文件夹',
    createSectionTitle: '新建空 Vault',
    createSectionDesc: '在指定父目录下创建一个新的空文件夹，并自动切换打开。',
    vaultNameLabel: 'Vault 名称',
    vaultNamePlaceholder: '例如: MyNotes',
    locationLabel: '存放位置',
    locationPlaceholder: '请选择父文件夹...',
    browseBtn: '浏览位置',
    previewPrefix: '将创建路径：',
    createBtn: '创建并打开',
    creatingBtn: '创建中...',
    missingLocation: '请先选择存放位置',
    invalidVaultName: '请输入有效的文件夹名称'
  },
  toasts: {
    saveFailed: (err) => `保存失败: ${err}`,
    openNoteFailed: (err) => `无法打开笔记: ${err}`,
    openVaultFailed: '打开 Vault 失败',
    createVaultFailed: '创建 Vault 失败',
    createdVault: (name) => `已创建并打开 Vault "${name}"`,
    overwroteMine: '已覆盖为当前编辑器内容',
    reloadedDisk: '已重新加载磁盘版本',
    cannotCreateNote: (target, reason) => `无法创建笔记 "${target}": ${reason}`,
    createNoteFailed: '创建笔记失败',
    createdNote: (relPath) => `已创建笔记 ${relPath}`,
    renamedWithLinks: (count) => `已重命名并同步更新 ${count} 处 Wiki Link`,
    deleteFailed: '删除失败',
    movedToTrash: '已移入系统 Recycle Bin',
    invalidFilename: '文件名无效'
  },
  editor: {
    properties: (count) => `Properties (${count})`,
    editYaml: 'Edit YAML',
    noProperties: '暂无属性',
    yamlError: (err) => `YAML 解析警告: ${err}`,
    clickEditLatex: '点击编辑 LaTeX 公式',
    unsupportedImg: (target) => `不支持的图片协议: ${target}`,
    missingImg: (target) => `未找到图片: ${target}`,
    copy: 'Copy',
    copied: 'Copied ✓',
    openWiki: (target) => `打开 ${target}`,
    createWiki: (target) => `点击创建并打开 "${target}"`,
    completionNoteCount: (count) => `${count} 篇笔记`,
    completionAliasPrefix: (stem) => `Alias → ${stem}`
  }
}

const EN_MESSAGES: AppMessages = {
  loadingVault: 'Loading vault...',
  saveBadge: {
    saving: 'Saving...',
    dirty: 'Unsaved',
    conflict: 'Conflict',
    saved: 'Saved'
  },
  titleBar: {
    toggleSidebar: 'Toggle sidebar (Ctrl+\\)',
    back: 'Back (Alt+Left)',
    forward: 'Forward (Alt+Right)',
    toggleMode: 'Toggle Live Preview / Source Mode (Ctrl+E)',
    livePreview: 'Live Preview',
    sourceMode: 'Source',
    quickSwitcher: 'Quick Switcher (Ctrl+O)',
    settings: 'Settings',
    minimize: 'Minimize',
    restore: 'Restore',
    maximize: 'Maximize',
    close: 'Close'
  },
  sidebar: {
    filesTab: 'Files',
    tagsTab: (count) => `Tags (${count})`,
    noVault: 'No Vault',
    manageVaults: 'Switch / New'
  },
  fileTree: {
    newNote: 'New note',
    newFolder: 'New folder',
    collapseAll: 'Collapse all',
    sortAsc: 'Sort: Name A → Z',
    sortDesc: 'Sort: Name Z → A',
    sortMtime: 'Sort: Modified time',
    emptyHint: 'No .md notes in this vault yet. Click above or right-click to create one.',
    defaultNoteName: 'Untitled',
    defaultFolderName: 'New Folder',
    invalidName: 'Invalid name',
    createFailed: 'Failed to create item',
    renameFailed: 'Failed to rename item'
  },
  contextMenu: {
    newNote: 'New note',
    newFolder: 'New folder',
    rename: 'Rename (F2)',
    reveal: 'Reveal in File Explorer',
    delete: 'Delete (Move to Recycle Bin)'
  },
  tagPane: {
    filterPlaceholder: 'Filter tags...',
    emptyVault: 'No #tags found in this vault',
    noMatch: 'No matching tags',
    noteCount: (count) => `${count} ${count === 1 ? 'note' : 'notes'}`
  },
  quickSwitcher: {
    placeholder: 'Search notes by name, path, or alias... (Enter to open or create)',
    vaultRoot: 'Vault root',
    createNote: (name) => `Create note: ${name}.md`,
    newNoteTag: 'New note',
    noMatch: 'No matching notes found'
  },
  backlinks: {
    header: (count) => `Linked mentions (${count})`,
    empty: 'No other notes link to this page yet',
    lineLabel: (line) => `Line ${line}`
  },
  confirm: {
    cancel: 'Cancel',
    confirm: 'Confirm',
    deleteFolderTitle: 'Delete folder?',
    deleteNoteTitle: 'Delete note?',
    deleteDesc: (relPath) =>
      `Move "${relPath}" to the system Recycle Bin (recoverable from Recycle Bin).`,
    deleteConfirm: 'Move to Recycle Bin'
  },
  conflict: {
    messagePrefix: 'was modified externally. Saving now will overwrite the version on disk.',
    reloadDisk: 'Reload from disk',
    overwriteMine: 'Overwrite with my changes'
  },
  emptyState: {
    hasVaultTitle: 'Select or create a note',
    noVaultTitle: 'Open or create a local Vault',
    hasVaultDesc: 'Pick a .md file from the left tree, or press Ctrl+O to jump or create a note.',
    noVaultDesc:
      'Notes are stored as plain .md files on local disk — no database, no cloud sync, ready to write.',
    newNote: 'New note',
    switchVault: 'Switch / Manage Vaults',
    openVault: 'Open local folder',
    createVault: 'Manage / New Vault',
    recentVaults: 'Recent vaults'
  },
  settings: {
    title: 'Appearance & Editor',
    language: 'Language / 界面语言',
    theme: 'Theme',
    themeDark: 'Obsidian Dark',
    themeLight: 'Obsidian Light',
    fontFamily: 'Font stack (ClearType)',
    fontSystem: 'Segoe UI + Microsoft YaHei UI',
    fontYahei: 'Microsoft YaHei UI first',
    fontMono: 'Cascadia Mono / Consolas',
    fontSize: (px) => `Font size (${px}px)`,
    editorMaxWidth: (px) => `Editor max width (${px}px)`,
    autoUpdateLinks: 'Update Wiki Links on rename'
  },
  vaultSwitcher: {
    title: 'Manage Vaults',
    recentTitle: 'Recent Vaults',
    noRecent: 'No recent vaults yet. Open or create a vault on the right.',
    currentBadge: 'Current',
    removeRecent: 'Remove from list',
    openSectionTitle: 'Open folder as vault',
    openSectionDesc: 'Choose an existing folder of Markdown notes to scan and open.',
    openBtn: 'Open',
    createSectionTitle: 'Create new vault',
    createSectionDesc: 'Create a new empty vault folder under the selected parent directory.',
    vaultNameLabel: 'Vault name',
    vaultNamePlaceholder: 'e.g. MyNotes',
    locationLabel: 'Location',
    locationPlaceholder: 'Select parent folder...',
    browseBtn: 'Browse',
    previewPrefix: 'Path: ',
    createBtn: 'Create & Open',
    creatingBtn: 'Creating...',
    missingLocation: 'Please select a parent folder first',
    invalidVaultName: 'Please enter a valid folder name'
  },
  toasts: {
    saveFailed: (err) => `Save failed: ${err}`,
    openNoteFailed: (err) => `Failed to open note: ${err}`,
    openVaultFailed: 'Failed to open vault',
    createVaultFailed: 'Failed to create vault',
    createdVault: (name) => `Created and opened vault "${name}"`,
    overwroteMine: 'Overwrote disk file with current editor content',
    reloadedDisk: 'Reloaded content from disk',
    cannotCreateNote: (target, reason) => `Cannot create note "${target}": ${reason}`,
    createNoteFailed: 'Failed to create note',
    createdNote: (relPath) => `Created note ${relPath}`,
    renamedWithLinks: (count) => `Renamed and updated ${count} Wiki Link(s)`,
    deleteFailed: 'Delete failed',
    movedToTrash: 'Moved to Recycle Bin',
    invalidFilename: 'Invalid file name'
  },
  editor: {
    properties: (count) => `Properties (${count})`,
    editYaml: 'Edit YAML',
    noProperties: 'No properties',
    yamlError: (err) => `YAML parse warning: ${err}`,
    clickEditLatex: 'Click to edit LaTeX',
    unsupportedImg: (target) => `Unsupported image protocol: ${target}`,
    missingImg: (target) => `Image not found: ${target}`,
    copy: 'Copy',
    copied: 'Copied ✓',
    openWiki: (target) => `Open ${target}`,
    createWiki: (target) => `Click to create and open "${target}"`,
    completionNoteCount: (count) => `${count} ${count === 1 ? 'note' : 'notes'}`,
    completionAliasPrefix: (stem) => `Alias → ${stem}`
  }
}

export function getMessages(lang: UILanguage): AppMessages {
  return lang === 'en' ? EN_MESSAGES : ZH_MESSAGES
}
