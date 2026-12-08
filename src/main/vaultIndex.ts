import { readFile, readdir, stat } from 'fs/promises'
import path from 'path'
import {
  buildTagTree,
  normalizeRelPath,
  parseNoteMeta,
  resolveWikiTarget,
  rewriteWikiLinksOnRename
} from '@shared/markdownParser'
import type { BacklinkItem, NoteMeta, VaultIndexSnapshot } from '@shared/types'
import { atomicWriteFile, resolveSafeVaultPath, shouldIgnoreEntry } from './vaultFs'

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg', '.bmp', '.avif'])
const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

export function isImageAttachment(relPath: string): boolean {
  const ext = path.extname(relPath).toLowerCase()
  return IMAGE_EXTENSIONS.has(ext)
}

export class VaultIndex {
  private notes: Record<string, NoteMeta> = {}
  private attachments = new Set<string>()

  clear(): void {
    this.notes = {}
    this.attachments.clear()
  }

  async fullScan(vaultPath: string): Promise<VaultIndexSnapshot> {
    const root = path.resolve(vaultPath)
    const mdFiles: string[] = []
    const attachmentFiles: string[] = []

    async function walk(currentAbs: string, currentRel: string): Promise<void> {
      const entries = await readdir(currentAbs, { withFileTypes: true })
      for (const entry of entries) {
        if (shouldIgnoreEntry(entry.name)) continue
        const childAbs = path.join(currentAbs, entry.name)
        const childRel = currentRel ? `${currentRel}/${entry.name}` : entry.name
        if (entry.isDirectory()) {
          await walk(childAbs, childRel)
        } else if (entry.isFile()) {
          const lower = entry.name.toLowerCase()
          if (lower.endsWith('.md')) {
            mdFiles.push(childRel)
          } else if (isImageAttachment(entry.name)) {
            attachmentFiles.push(childRel)
          }
        }
      }
    }

    await walk(root, '')

    const nextNotes: Record<string, NoteMeta> = {}
    const BATCH_SIZE = 24
    for (let i = 0; i < mdFiles.length; i += BATCH_SIZE) {
      const batch = mdFiles.slice(i, i + BATCH_SIZE)
      const parsed = await Promise.all(
        batch.map(async (relPath) => {
          const abs = resolveSafeVaultPath(root, relPath)
          const [content, st] = await Promise.all([readFile(abs, 'utf8'), stat(abs)])
          return parseNoteMeta(relPath, content, st.mtimeMs)
        })
      )
      for (const meta of parsed) {
        nextNotes[meta.relPath] = meta
      }
    }

    this.notes = nextNotes
    this.attachments = new Set(attachmentFiles.sort((a, b) => NATURAL_COLLATOR.compare(a, b)))
    return this.getSnapshot()
  }

  async updateFile(vaultPath: string, relPath: string): Promise<void> {
    const norm = normalizeRelPath(relPath)
    if (!norm) return

    let abs: string
    try {
      abs = resolveSafeVaultPath(vaultPath, norm)
    } catch {
      return
    }

    try {
      const st = await stat(abs)
      if (!st.isFile()) return
      if (norm.toLowerCase().endsWith('.md')) {
        const content = await readFile(abs, 'utf8')
        this.notes[norm] = parseNoteMeta(norm, content, st.mtimeMs)
      } else if (isImageAttachment(norm)) {
        this.attachments.add(norm)
      }
    } catch {
      this.removeFile(norm)
    }
  }

  removeFile(relPath: string): void {
    const norm = normalizeRelPath(relPath)
    delete this.notes[norm]
    this.attachments.delete(norm)
  }

  removeFolderPrefix(folderRelPath: string): void {
    const prefix = normalizeRelPath(folderRelPath)
    if (!prefix) return
    const slashPrefix = `${prefix}/`
    for (const key of Object.keys(this.notes)) {
      if (key === prefix || key.startsWith(slashPrefix)) {
        delete this.notes[key]
      }
    }
    for (const att of [...this.attachments]) {
      if (att === prefix || att.startsWith(slashPrefix)) {
        this.attachments.delete(att)
      }
    }
  }

  getBacklinks(targetRelPath: string): BacklinkItem[] {
    const normTarget = normalizeRelPath(targetRelPath)
    const items: BacklinkItem[] = []

    for (const note of Object.values(this.notes)) {
      for (const link of note.outgoingLinks) {
        // Ignore pure same-file heading anchors `[[#Heading]]`
        if (!link.target && note.relPath === normTarget) continue
        const resolved = resolveWikiTarget(link.target, note.relPath, this.notes)
        if (resolved === normTarget) {
          items.push({
            sourceRelPath: note.relPath,
            sourceStem: note.stem,
            line: link.line,
            snippet: link.snippet
          })
        }
      }
    }

    return items.sort(
      (a, b) => NATURAL_COLLATOR.compare(a.sourceRelPath, b.sourceRelPath) || a.line - b.line
    )
  }

  async propagateRenameLinks(
    vaultPath: string,
    oldRelPath: string,
    newRelPath: string,
    markSelfWrite?: (relPath: string) => void
  ): Promise<number> {
    let updatedLinksCount = 0
    const noteKeys = Object.keys(this.notes)

    for (const relPath of noteKeys) {
      const abs = resolveSafeVaultPath(vaultPath, relPath)
      let content: string
      try {
        content = await readFile(abs, 'utf8')
      } catch {
        continue
      }
      const rewritten = rewriteWikiLinksOnRename(content, oldRelPath, newRelPath)
      if (rewritten.count > 0) {
        markSelfWrite?.(relPath)
        await atomicWriteFile(abs, rewritten.content)
        const st = await stat(abs)
        this.notes[relPath] = parseNoteMeta(relPath, rewritten.content, st.mtimeMs)
        updatedLinksCount += rewritten.count
      }
    }

    return updatedLinksCount
  }

  getSnapshot(): VaultIndexSnapshot {
    const { tagTree, allTags } = buildTagTree(this.notes)
    const attachments = [...this.attachments].sort((a, b) => NATURAL_COLLATOR.compare(a, b))
    return {
      notes: { ...this.notes },
      attachments,
      tagTree,
      allTags
    }
  }
}
