import { BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { mkdir, readFile, rename, stat } from 'fs/promises'
import path from 'path'
import {
  basenamePosix,
  dirnamePosix,
  normalizeRelPath,
  validateFileName
} from '@shared/markdownParser'
import type {
  AppSettings,
  CreateItemResult,
  DeleteResult,
  FileTreeNode,
  InitialState,
  OpenVaultResult,
  ReadNoteResult,
  RenameResult,
  SaveNoteResult
} from '@shared/types'
import {
  type PersistedAppConfig,
  pushRecentVault,
  removeRecentVaultEntry,
  saveAppConfig
} from './appConfig'
import {
  atomicWriteFile,
  buildFileTree,
  resolveSafeVaultPath,
  sha256,
  trashVaultItem,
  VaultWatcher
} from './vaultFs'
import { VaultIndex } from './vaultIndex'

export class VaultController {
  private vaultPath: string | null = null
  private watcher: VaultWatcher | null = null
  public readonly index = new VaultIndex()
  private config: PersistedAppConfig
  private mainWindow: BrowserWindow | null = null

  constructor(config: PersistedAppConfig) {
    this.config = config
  }

  attachWindow(win: BrowserWindow): void {
    this.mainWindow = win
  }

  getVaultPath(): string | null {
    return this.vaultPath
  }

  getConfig(): PersistedAppConfig {
    return this.config
  }

  private msg(zh: string, en: string): string {
    return this.config.settings.language === 'en' ? en : zh
  }

  private emitToRenderer(channel: string, payload: unknown): void {
    if (this.mainWindow && !this.mainWindow.isDestroyed()) {
      this.mainWindow.webContents.send(channel, payload)
    }
  }

  async openVault(targetPath: string): Promise<OpenVaultResult> {
    const resolved = path.resolve(targetPath)
    try {
      const st = await stat(resolved)
      if (!st.isDirectory()) {
        return { ok: false, error: this.msg('所选路径不是有效文件夹', 'Selected path is not a valid folder') }
      }
    } catch {
      return { ok: false, error: this.msg('找不到该文件夹或无权访问', 'Folder not found or inaccessible') }
    }

    if (this.watcher) {
      this.watcher.close()
      this.watcher = null
    }

    this.vaultPath = resolved
    this.index.clear()

    const [tree, indexSnapshot] = await Promise.all([
      buildFileTree(resolved),
      this.index.fullScan(resolved)
    ])

    this.config.lastVault = resolved
    this.config.recentVaults = pushRecentVault(this.config.recentVaults, resolved)
    await saveAppConfig(this.config).catch(() => undefined)

    this.watcher = new VaultWatcher({
      vaultPath: resolved,
      onTreeChanged: () => {
        void this.refreshTreeAndIndex()
      },
      onExternalFileChanged: (relPath) => {
        void this.handleExternalFileChange(relPath)
      }
    })
    this.watcher.start()

    return {
      ok: true,
      vaultPath: resolved,
      tree,
      index: indexSnapshot,
      expandedFolders: this.config.expandedFolders[resolved] ?? [],
      recentVaults: this.config.recentVaults
    }
  }

  private async refreshTreeAndIndex(): Promise<void> {
    if (!this.vaultPath) return
    try {
      const [tree, snapshot] = await Promise.all([
        buildFileTree(this.vaultPath),
        this.index.fullScan(this.vaultPath)
      ])
      this.emitToRenderer('vault:tree-changed', tree)
      this.emitToRenderer('vault:index-updated', snapshot)
    } catch {
      // Ignore transient filesystem errors during external batch operations
    }
  }

  private async handleExternalFileChange(relPath: string): Promise<void> {
    if (!this.vaultPath) return
    await this.index.updateFile(this.vaultPath, relPath)
    this.emitToRenderer('vault:index-updated', this.index.getSnapshot())
    this.emitToRenderer('vault:external-file-changed', normalizeRelPath(relPath))
  }

  async getInitialState(): Promise<InitialState> {
    let tree: FileTreeNode[] = []
    if (this.vaultPath) {
      tree = await buildFileTree(this.vaultPath).catch(() => [])
    }
    return {
      vaultPath: this.vaultPath,
      recentVaults: this.config.recentVaults,
      expandedFolders: this.vaultPath ? this.config.expandedFolders[this.vaultPath] ?? [] : [],
      settings: this.config.settings,
      isMaximized: this.mainWindow ? this.mainWindow.isMaximized() : false,
      tree,
      index: this.index.getSnapshot()
    }
  }

  dispose(): void {
    if (this.watcher) {
      this.watcher.close()
      this.watcher = null
    }
  }

  registerIpcHandlers(): void {
    ipcMain.handle('vault:get-initial-state', () => this.getInitialState())

    ipcMain.handle('vault:pick-folder', async () => {
      const win = this.mainWindow
      const title = this.msg('选择文件夹', 'Select Folder')
      const result = win
        ? await dialog.showOpenDialog(win, {
            title,
            properties: ['openDirectory', 'createDirectory']
          })
        : await dialog.showOpenDialog({
            title,
            properties: ['openDirectory', 'createDirectory']
          })
      if (result.canceled || result.filePaths.length === 0) {
        return null
      }
      return result.filePaths[0]
    })

    ipcMain.handle('vault:open', async (_event, targetPath: string) => {
      return this.openVault(targetPath)
    })

    ipcMain.handle(
      'vault:create',
      async (_event, parentDir: string, rawName: string): Promise<OpenVaultResult> => {
        const name = rawName.trim()
        const check = validateFileName(name, this.config.settings.language)
        if (!check.valid) {
          return { ok: false, error: check.error }
        }
        if (!parentDir || !parentDir.trim()) {
          return { ok: false, error: this.msg('请先选择父文件夹', 'Please select a parent folder') }
        }
        const resolvedParent = path.resolve(parentDir)
        try {
          const pst = await stat(resolvedParent)
          if (!pst.isDirectory()) {
            return { ok: false, error: this.msg('父路径不是有效文件夹', 'Parent path is not a valid folder') }
          }
        } catch {
          return { ok: false, error: this.msg('找不到父文件夹或无权访问', 'Parent folder not found or inaccessible') }
        }

        const targetPath = path.join(resolvedParent, name)
        const exists = await stat(targetPath)
          .then(() => true)
          .catch(() => false)
        if (exists) {
          return {
            ok: false,
            error: this.msg(`文件夹 "${name}" 已存在`, `Folder "${name}" already exists`)
          }
        }

        try {
          await mkdir(targetPath, { recursive: false })
          return this.openVault(targetPath)
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) }
        }
      }
    )

    ipcMain.handle('vault:remove-recent', async (_event, targetPath: string) => {
      const resolved = path.resolve(targetPath)
      this.config.recentVaults = removeRecentVaultEntry(this.config.recentVaults, resolved)
      if (this.config.lastVault && path.resolve(this.config.lastVault).toLowerCase() === resolved.toLowerCase()) {
        this.config.lastVault = this.config.recentVaults[0] ?? null
      }
      await saveAppConfig(this.config).catch(() => undefined)
      return this.config.recentVaults
    })

    ipcMain.handle('vault:get-tree', async () => {
      if (!this.vaultPath) return []
      return buildFileTree(this.vaultPath)
    })

    ipcMain.handle('vault:get-index', () => {
      return this.index.getSnapshot()
    })

    ipcMain.handle('vault:get-backlinks', (_event, relPath: string) => {
      return this.index.getBacklinks(relPath)
    })

    ipcMain.handle('note:read', async (_event, relPath: string): Promise<ReadNoteResult> => {
      if (!this.vaultPath) {
        throw new Error('No vault opened')
      }
      const norm = normalizeRelPath(relPath)
      const absPath = resolveSafeVaultPath(this.vaultPath, norm)
      const [content, st] = await Promise.all([readFile(absPath, 'utf8'), stat(absPath)])
      return {
        relPath: norm,
        content,
        mtimeMs: st.mtimeMs,
        hash: sha256(content)
      }
    })

    ipcMain.handle(
      'note:save',
      async (
        _event,
        relPath: string,
        content: string,
        expectedHash?: string,
        forceOverwrite?: boolean
      ): Promise<SaveNoteResult> => {
        if (!this.vaultPath) {
          return { ok: false, error: this.msg('尚未打开 Vault', 'No vault is currently open') }
        }
        const norm = normalizeRelPath(relPath)
        const absPath = resolveSafeVaultPath(this.vaultPath, norm)

        try {
          if (!forceOverwrite && expectedHash) {
            try {
              const [diskContent, diskStat] = await Promise.all([
                readFile(absPath, 'utf8'),
                stat(absPath)
              ])
              const diskHash = sha256(diskContent)
              if (diskHash !== expectedHash) {
                return {
                  ok: false,
                  conflict: {
                    diskContent,
                    diskMtimeMs: diskStat.mtimeMs,
                    diskHash
                  }
                }
              }
            } catch (err) {
              const code = (err as NodeJS.ErrnoException | undefined)?.code
              if (code !== 'ENOENT') throw err
            }
          }

          this.watcher?.markSelfWrite(norm)
          await atomicWriteFile(absPath, content)
          const st = await stat(absPath)
          await this.index.updateFile(this.vaultPath, norm)
          this.emitToRenderer('vault:index-updated', this.index.getSnapshot())
          return {
            ok: true,
            mtimeMs: st.mtimeMs,
            hash: sha256(content)
          }
        } catch (err) {
          return {
            ok: false,
            error: err instanceof Error ? err.message : String(err)
          }
        }
      }
    )

    ipcMain.handle(
      'note:create',
      async (
        _event,
        parentRelDir: string,
        rawName: string,
        initialContent?: string
      ): Promise<CreateItemResult> => {
        if (!this.vaultPath) {
          return { ok: false, error: this.msg('尚未打开 Vault', 'No vault is currently open') }
        }

        const trimmed = rawName.trim()
        const withoutExt = trimmed.toLowerCase().endsWith('.md') ? trimmed.slice(0, -3) : trimmed
        const check = validateFileName(withoutExt, this.config.settings.language)
        if (!check.valid) {
          return { ok: false, error: check.error }
        }

        const fileName = `${withoutExt}.md`
        const cleanParent = normalizeRelPath(parentRelDir)
        const relPath = cleanParent ? `${cleanParent}/${fileName}` : fileName

        try {
          const parentAbs = cleanParent
            ? resolveSafeVaultPath(this.vaultPath, cleanParent)
            : path.resolve(this.vaultPath)
          await mkdir(parentAbs, { recursive: true })
          const absPath = resolveSafeVaultPath(this.vaultPath, relPath)

          const exists = await stat(absPath)
            .then(() => true)
            .catch(() => false)
          if (exists) {
            return {
              ok: false,
              error: this.msg(`笔记 "${fileName}" 已存在`, `Note "${fileName}" already exists`)
            }
          }

          const body = initialContent ?? `# ${withoutExt}\n\n`
          this.watcher?.markSelfWrite(relPath)
          await atomicWriteFile(absPath, body)
          await this.index.updateFile(this.vaultPath, relPath)
          const tree = await buildFileTree(this.vaultPath)
          this.emitToRenderer('vault:tree-changed', tree)
          this.emitToRenderer('vault:index-updated', this.index.getSnapshot())
          return { ok: true, relPath }
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) }
        }
      }
    )

    ipcMain.handle(
      'folder:create',
      async (_event, parentRelDir: string, rawName: string): Promise<CreateItemResult> => {
        if (!this.vaultPath) {
          return { ok: false, error: this.msg('尚未打开 Vault', 'No vault is currently open') }
        }
        const check = validateFileName(rawName, this.config.settings.language)
        if (!check.valid) {
          return { ok: false, error: check.error }
        }
        const cleanParent = normalizeRelPath(parentRelDir)
        const relPath = cleanParent ? `${cleanParent}/${rawName}` : rawName

        try {
          const absPath = resolveSafeVaultPath(this.vaultPath, relPath)
          const exists = await stat(absPath)
            .then(() => true)
            .catch(() => false)
          if (exists) {
            return {
              ok: false,
              error: this.msg(`文件夹 "${rawName}" 已存在`, `Folder "${rawName}" already exists`)
            }
          }
          await mkdir(absPath, { recursive: false })
          const tree = await buildFileTree(this.vaultPath)
          this.emitToRenderer('vault:tree-changed', tree)
          return { ok: true, relPath }
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) }
        }
      }
    )

    ipcMain.handle(
      'item:rename',
      async (
        _event,
        relPath: string,
        newNameInput: string,
        updateLinks?: boolean
      ): Promise<RenameResult> => {
        if (!this.vaultPath) {
          return { ok: false, error: this.msg('尚未打开 Vault', 'No vault is currently open') }
        }

        const oldRel = normalizeRelPath(relPath)
        const oldAbs = resolveSafeVaultPath(this.vaultPath, oldRel)

        let st
        try {
          st = await stat(oldAbs)
        } catch {
          return { ok: false, error: this.msg('目标不存在', 'Target does not exist') }
        }

        const parentDir = dirnamePosix(oldRel)
        const isFile = st.isFile()
        let finalNewName = newNameInput

        if (isFile) {
          const stemCheckInput = finalNewName.toLowerCase().endsWith('.md')
            ? finalNewName.slice(0, -3)
            : finalNewName
          const validation = validateFileName(stemCheckInput, this.config.settings.language)
          if (!validation.valid) {
            return { ok: false, error: validation.error }
          }
          finalNewName = `${stemCheckInput}.md`
        } else {
          const validation = validateFileName(finalNewName, this.config.settings.language)
          if (!validation.valid) {
            return { ok: false, error: validation.error }
          }
        }

        const newRel = parentDir ? `${parentDir}/${finalNewName}` : finalNewName
        if (newRel === oldRel) {
          return { ok: true, newRelPath: newRel, updatedLinksCount: 0 }
        }

        const newAbs = resolveSafeVaultPath(this.vaultPath, newRel)
        const caseOnlyRename = oldRel.toLowerCase() === newRel.toLowerCase()

        if (!caseOnlyRename) {
          const targetExists = await stat(newAbs)
            .then(() => true)
            .catch(() => false)
          if (targetExists) {
            return {
              ok: false,
              error: this.msg(`"${finalNewName}" 已存在`, `"${finalNewName}" already exists`)
            }
          }
        }

        try {
          const shouldPropagate =
            updateLinks ?? this.config.settings.autoUpdateLinksOnRename

          let movedNotes: { oldRelPath: string; newRelPath: string }[] = []
          if (!isFile) {
            const snapshot = this.index.getSnapshot()
            const prefix = `${oldRel}/`
            movedNotes = Object.keys(snapshot.notes)
              .filter((k) => k === oldRel || k.startsWith(prefix))
              .map((k) => ({
                oldRelPath: k,
                newRelPath: `${newRel}${k.slice(oldRel.length)}`
              }))
          }

          if (isFile) {
            this.watcher?.markSelfWrite(oldRel)
            this.watcher?.markSelfWrite(newRel)
          }

          if (caseOnlyRename && process.platform === 'win32') {
            // Windows NTFS requires a two-step rename to change casing only
            const tempAbs = path.join(
              path.dirname(oldAbs),
              `.obsidian-lite.case.${Date.now()}.${basenamePosix(oldRel)}`
            )
            await rename(oldAbs, tempAbs)
            await rename(tempAbs, newAbs)
          } else {
            await rename(oldAbs, newAbs)
          }

          let updatedLinksCount = 0
          if (isFile) {
            this.index.removeFile(oldRel)
            await this.index.updateFile(this.vaultPath, newRel)
            if (shouldPropagate) {
              updatedLinksCount = await this.index.propagateRenameLinks(
                this.vaultPath,
                oldRel,
                newRel,
                (p) => this.watcher?.markSelfWrite(p)
              )
            }
          } else {
            await this.index.fullScan(this.vaultPath)
            if (shouldPropagate) {
              for (const pair of movedNotes) {
                updatedLinksCount += await this.index.propagateRenameLinks(
                  this.vaultPath,
                  pair.oldRelPath,
                  pair.newRelPath,
                  (p) => this.watcher?.markSelfWrite(p)
                )
              }
            }
          }

          const tree = await buildFileTree(this.vaultPath)
          this.emitToRenderer('vault:tree-changed', tree)
          this.emitToRenderer('vault:index-updated', this.index.getSnapshot())

          return {
            ok: true,
            newRelPath: newRel,
            updatedLinksCount
          }
        } catch (err) {
          return { ok: false, error: err instanceof Error ? err.message : String(err) }
        }
      }
    )

    ipcMain.handle('item:delete', async (_event, relPath: string): Promise<DeleteResult> => {
      if (!this.vaultPath) {
        return { ok: false, error: this.msg('尚未打开 Vault', 'No vault is currently open') }
      }
      const norm = normalizeRelPath(relPath)
      try {
        const absPath = resolveSafeVaultPath(this.vaultPath, norm)
        const st = await stat(absPath)
        await trashVaultItem(this.vaultPath, norm)
        if (st.isDirectory()) {
          this.index.removeFolderPrefix(norm)
        } else {
          this.index.removeFile(norm)
        }
        const tree = await buildFileTree(this.vaultPath)
        this.emitToRenderer('vault:tree-changed', tree)
        this.emitToRenderer('vault:index-updated', this.index.getSnapshot())
        return { ok: true }
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : String(err) }
      }
    })

    ipcMain.handle('item:reveal', async (_event, relPath: string) => {
      if (!this.vaultPath) return
      const absPath = resolveSafeVaultPath(this.vaultPath, normalizeRelPath(relPath))
      shell.showItemInFolder(absPath)
    })

    ipcMain.handle(
      'config:update-settings',
      async (_event, partial: Partial<AppSettings>): Promise<AppSettings> => {
        this.config.settings = {
          ...this.config.settings,
          ...partial
        }
        await saveAppConfig(this.config).catch(() => undefined)
        return this.config.settings
      }
    )

    ipcMain.handle(
      'config:save-expanded',
      async (_event, vaultPath: string, expanded: string[]) => {
        this.config.expandedFolders[path.resolve(vaultPath)] = expanded
        await saveAppConfig(this.config).catch(() => undefined)
      }
    )

    ipcMain.handle('window:minimize', () => {
      this.mainWindow?.minimize()
    })

    ipcMain.handle('window:maximize-toggle', () => {
      if (!this.mainWindow) return false
      if (this.mainWindow.isMaximized()) {
        this.mainWindow.unmaximize()
      } else {
        this.mainWindow.maximize()
      }
      return this.mainWindow.isMaximized()
    })

    ipcMain.handle('window:close', () => {
      this.mainWindow?.close()
    })

    ipcMain.handle('window:is-maximized', () => {
      return this.mainWindow?.isMaximized() ?? false
    })
  }
}
