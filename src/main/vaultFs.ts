import { createHash } from 'crypto'
import { watch, type FSWatcher } from 'fs'
import { mkdir, readdir, rename, rm, stat, writeFile } from 'fs/promises'
import path from 'path'
import type { FileTreeNode } from '@shared/types'

const IGNORED_DIR_NAMES = new Set(['.git', '.obsidian', '.trash', 'node_modules'])
const TEMP_PREFIX = '.obsidian-lite.tmp.'
const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
const RETRYABLE_WIN_ERRORS = new Set(['EPERM', 'EBUSY', 'EACCES'])

export function toPosixRel(vaultPath: string, absPath: string): string {
  const rel = path.relative(path.resolve(vaultPath), path.resolve(absPath))
  return rel.split(path.sep).join('/')
}

export function resolveSafeVaultPath(vaultPath: string, relPath: string): string {
  const root = path.resolve(vaultPath)
  if (path.isAbsolute(relPath)) {
    throw new Error(`Path traversal rejected: absolute path "${relPath}" is not allowed`)
  }
  const normalizedInput = relPath.replace(/\\/g, '/')
  const abs = path.resolve(root, normalizedInput)
  const rel = path.relative(root, abs)
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`Path traversal rejected: "${relPath}" escapes vault root`)
  }
  if (process.platform === 'win32') {
    const rootDrive = path.parse(root).root.toLowerCase()
    const absDrive = path.parse(abs).root.toLowerCase()
    if (rootDrive !== absDrive) {
      throw new Error(`Path traversal rejected: "${relPath}" crosses drive root`)
    }
  }
  return abs
}

export function sha256(content: string): string {
  return createHash('sha256').update(content, 'utf8').digest('hex')
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

export async function atomicWriteFile(absPath: string, content: string): Promise<void> {
  const dir = path.dirname(absPath)
  await mkdir(dir, { recursive: true })
  const tempPath = path.join(
    dir,
    `${TEMP_PREFIX}${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}`
  )

  try {
    await writeFile(tempPath, content, 'utf8')
    let lastError: unknown
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await rename(tempPath, absPath)
        return
      } catch (err) {
        lastError = err
        const code = (err as NodeJS.ErrnoException | undefined)?.code
        if (code && RETRYABLE_WIN_ERRORS.has(code) && attempt < 4) {
          await delay(30 * (attempt + 1))
          continue
        }
        throw err
      }
    }
    throw lastError
  } catch (err) {
    await rm(tempPath, { force: true }).catch(() => undefined)
    throw err
  }
}

export function shouldIgnoreEntry(name: string): boolean {
  if (IGNORED_DIR_NAMES.has(name)) return true
  if (name.startsWith(TEMP_PREFIX)) return true
  if (name === '.DS_Store' || name === 'Thumbs.db') return true
  return false
}

export function isIgnoredRelPath(relPath: string): boolean {
  const segments = relPath.replace(/\\/g, '/').split('/')
  return segments.some((seg) => shouldIgnoreEntry(seg))
}

export async function buildFileTree(vaultPath: string): Promise<FileTreeNode[]> {
  const root = path.resolve(vaultPath)

  async function walk(currentAbs: string, currentRel: string): Promise<FileTreeNode[]> {
    const entries = await readdir(currentAbs, { withFileTypes: true })
    const folders: FileTreeNode[] = []
    const files: FileTreeNode[] = []

    for (const entry of entries) {
      if (shouldIgnoreEntry(entry.name)) continue
      const childAbs = path.join(currentAbs, entry.name)
      const childRel = currentRel ? `${currentRel}/${entry.name}` : entry.name

      if (entry.isDirectory()) {
        const children = await walk(childAbs, childRel)
        folders.push({
          type: 'folder',
          name: entry.name,
          relPath: childRel,
          children
        })
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        let mtimeMs = 0
        try {
          const st = await stat(childAbs)
          mtimeMs = st.mtimeMs
        } catch {
          mtimeMs = 0
        }
        files.push({
          type: 'file',
          name: entry.name,
          relPath: childRel,
          mtimeMs
        })
      }
    }

    folders.sort((a, b) => NATURAL_COLLATOR.compare(a.name, b.name))
    files.sort((a, b) => NATURAL_COLLATOR.compare(a.name, b.name))
    return [...folders, ...files]
  }

  return walk(root, '')
}

export async function trashVaultItem(vaultPath: string, relPath: string): Promise<void> {
  const absPath = resolveSafeVaultPath(vaultPath, relPath)
  const { shell } = await import('electron')
  await shell.trashItem(absPath)
}

export interface VaultWatcherOptions {
  vaultPath: string
  onTreeChanged: () => void
  onExternalFileChanged: (relPath: string) => void
}

export class VaultWatcher {
  private readonly vaultPath: string
  private readonly onTreeChanged: () => void
  private readonly onExternalFileChanged: (relPath: string) => void
  private watcher: FSWatcher | null = null
  private recentSelfWrites = new Map<string, number>()
  private treeTimer: NodeJS.Timeout | null = null
  private fileTimers = new Map<string, NodeJS.Timeout>()
  private closed = false

  constructor(options: VaultWatcherOptions) {
    this.vaultPath = path.resolve(options.vaultPath)
    this.onTreeChanged = options.onTreeChanged
    this.onExternalFileChanged = options.onExternalFileChanged
  }

  start(): void {
    if (this.closed || this.watcher) return
    try {
      this.watcher = watch(this.vaultPath, { recursive: true }, (eventType, filename) => {
        if (this.closed || !filename) return
        const relPath = filename.replace(/\\/g, '/')
        if (isIgnoredRelPath(relPath)) return

        this.scheduleTreeRefresh()

        if (relPath.toLowerCase().endsWith('.md')) {
          if (this.isSelfWrite(relPath)) return
          if (eventType === 'change' || eventType === 'rename') {
            this.scheduleExternalFileNotify(relPath)
          }
        }
      })

      this.watcher.on('error', () => {
        // Ignore transient watch errors on Windows (e.g., folder deleted externally)
      })
    } catch {
      // Fallback safely if recursive fs.watch is unavailable
      this.watcher = null
    }
  }

  markSelfWrite(relPath: string): void {
    const key = this.normalizeKey(relPath)
    this.recentSelfWrites.set(key, Date.now() + 1200)
  }

  private normalizeKey(relPath: string): string {
    const posix = relPath.replace(/\\/g, '/')
    return process.platform === 'win32' ? posix.toLowerCase() : posix
  }

  private isSelfWrite(relPath: string): boolean {
    const key = this.normalizeKey(relPath)
    const expiry = this.recentSelfWrites.get(key)
    if (!expiry) return false
    if (Date.now() <= expiry) return true
    this.recentSelfWrites.delete(key)
    return false
  }

  private scheduleTreeRefresh(): void {
    if (this.treeTimer) clearTimeout(this.treeTimer)
    this.treeTimer = setTimeout(() => {
      this.treeTimer = null
      if (!this.closed) {
        this.onTreeChanged()
      }
    }, 250)
  }

  private scheduleExternalFileNotify(relPath: string): void {
    const key = this.normalizeKey(relPath)
    const prev = this.fileTimers.get(key)
    if (prev) clearTimeout(prev)
    const timer = setTimeout(() => {
      this.fileTimers.delete(key)
      if (!this.closed && !this.isSelfWrite(relPath)) {
        this.onExternalFileChanged(relPath)
      }
    }, 250)
    this.fileTimers.set(key, timer)
  }

  close(): void {
    this.closed = true
    if (this.treeTimer) {
      clearTimeout(this.treeTimer)
      this.treeTimer = null
    }
    for (const timer of this.fileTimers.values()) {
      clearTimeout(timer)
    }
    this.fileTimers.clear()
    this.recentSelfWrites.clear()
    if (this.watcher) {
      this.watcher.close()
      this.watcher = null
    }
  }
}
