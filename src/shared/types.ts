export interface FileTreeNode {
  type: 'folder' | 'file'
  name: string
  /** Relative path from vault root using POSIX `/` separators */
  relPath: string
  children?: FileTreeNode[]
  mtimeMs?: number
}

export interface HeadingMeta {
  text: string
  level: number
  /** 1-based line number */
  line: number
}

export interface OutgoingLink {
  raw: string
  target: string
  heading?: string
  alias?: string
  /** 1-based line number */
  line: number
  snippet: string
}

export interface NoteMeta {
  relPath: string
  /** Filename without `.md` extension */
  stem: string
  /** Parent relative folder (`""` for vault root) */
  folder: string
  headings: HeadingMeta[]
  aliases: string[]
  tags: string[]
  outgoingLinks: OutgoingLink[]
  mtimeMs: number
}

export interface BacklinkItem {
  sourceRelPath: string
  sourceStem: string
  /** 1-based line number */
  line: number
  snippet: string
}

export interface TagTreeNode {
  name: string
  fullTag: string
  count: number
  notes: string[]
  children: TagTreeNode[]
}

export interface VaultIndexSnapshot {
  notes: Record<string, NoteMeta>
  attachments: string[]
  tagTree: TagTreeNode[]
  allTags: { tag: string; count: number }[]
}

export interface ReadNoteResult {
  relPath: string
  content: string
  mtimeMs: number
  hash: string
}

export interface SaveConflictInfo {
  diskContent: string
  diskMtimeMs: number
  diskHash: string
}

export interface SaveNoteResult {
  ok: boolean
  mtimeMs?: number
  hash?: string
  conflict?: SaveConflictInfo
  error?: string
}

export interface CreateItemResult {
  ok: boolean
  relPath?: string
  error?: string
}

export interface RenameResult {
  ok: boolean
  newRelPath?: string
  updatedLinksCount?: number
  error?: string
}

export interface DeleteResult {
  ok: boolean
  error?: string
}

export type ThemeMode = 'dark' | 'light'
export type FontFamilyPreset = 'system' | 'yahei' | 'mono'
export type TreeSortMode = 'name-asc' | 'name-desc' | 'mtime-desc'
export type UILanguage = 'zh' | 'en'

export interface AppSettings {
  theme: ThemeMode
  language: UILanguage
  fontFamily: FontFamilyPreset
  fontSize: number
  editorMaxWidth: number
  autoUpdateLinksOnRename: boolean
  livePreview: boolean
}

export interface InitialState {
  vaultPath: string | null
  recentVaults: string[]
  expandedFolders: string[]
  settings: AppSettings
  isMaximized: boolean
  tree: FileTreeNode[]
  index: VaultIndexSnapshot
}

export interface OpenVaultResult {
  ok: boolean
  vaultPath?: string
  tree?: FileTreeNode[]
  index?: VaultIndexSnapshot
  expandedFolders?: string[]
  recentVaults?: string[]
  error?: string
}

export interface VaultApi {
  getInitialState(): Promise<InitialState>
  pickVaultFolder(): Promise<string | null>
  openVault(vaultPath: string): Promise<OpenVaultResult>
  createVault(parentDir: string, name: string): Promise<OpenVaultResult>
  removeRecentVault(vaultPath: string): Promise<string[]>
  getTree(): Promise<FileTreeNode[]>
  getIndex(): Promise<VaultIndexSnapshot>
  getBacklinks(relPath: string): Promise<BacklinkItem[]>
  readNote(relPath: string): Promise<ReadNoteResult>
  saveNote(
    relPath: string,
    content: string,
    expectedHash?: string,
    forceOverwrite?: boolean
  ): Promise<SaveNoteResult>
  createNote(parentRelDir: string, name: string, initialContent?: string): Promise<CreateItemResult>
  createFolder(parentRelDir: string, name: string): Promise<CreateItemResult>
  renameItem(relPath: string, newName: string, updateLinks?: boolean): Promise<RenameResult>
  deleteItem(relPath: string): Promise<DeleteResult>
  revealItem(relPath: string): Promise<void>
  updateSettings(partial: Partial<AppSettings>): Promise<AppSettings>
  saveExpandedFolders(vaultPath: string, expanded: string[]): Promise<void>
  minimizeWindow(): Promise<void>
  toggleMaximizeWindow(): Promise<boolean>
  closeWindow(): Promise<void>
  isWindowMaximized(): Promise<boolean>
  onTreeChanged(callback: (tree: FileTreeNode[]) => void): () => void
  onIndexUpdated(callback: (index: VaultIndexSnapshot) => void): () => void
  onExternalFileChanged(callback: (relPath: string) => void): () => void
  onWindowMaximizedChanged(callback: (isMaximized: boolean) => void): () => void
}

declare global {
  interface Window {
    vaultApi: VaultApi
  }
}
