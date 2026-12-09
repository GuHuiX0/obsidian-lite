import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  FilePlus,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus
} from './Icons'
import { validateFileName } from '@shared/markdownParser'
import type { FileTreeNode, RenameResult, TreeSortMode, UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'
import type { ContextMenuTarget } from './ContextMenu'

interface CreatingDraft {
  parentRelDir: string
  kind: 'file' | 'folder'
}

interface FileTreeProps {
  language: UILanguage
  tree: FileTreeNode[]
  activeNoteRelPath: string | null
  expandedFolders: Set<string>
  onToggleFolder: (relPath: string) => void
  onEnsureExpanded: (relPath: string) => void
  onCollapseAll: () => void
  onOpenNote: (relPath: string) => void
  onCreateNote: (
    parentRelDir: string,
    name: string
  ) => Promise<{ ok: boolean; relPath?: string; error?: string }>
  onCreateFolder: (
    parentRelDir: string,
    name: string
  ) => Promise<{ ok: boolean; relPath?: string; error?: string }>
  onRenameItem: (relPath: string, newName: string) => Promise<RenameResult>
  onRequestDelete: (relPath: string, kind: 'file' | 'folder') => void
  onOpenContextMenu: (target: ContextMenuTarget) => void
  externalCreateCommand?: { seq: number; kind: 'file' | 'folder'; parentRelDir: string } | null
  externalRenameCommand?: { seq: number; relPath: string } | null
}

const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

function sortTreeNodes(nodes: FileTreeNode[], mode: TreeSortMode): FileTreeNode[] {
  const folders: FileTreeNode[] = []
  const files: FileTreeNode[] = []

  for (const node of nodes) {
    if (node.type === 'folder') {
      folders.push({
        ...node,
        children: node.children ? sortTreeNodes(node.children, mode) : []
      })
    } else {
      files.push(node)
    }
  }

  folders.sort((a, b) =>
    mode === 'name-desc'
      ? NATURAL_COLLATOR.compare(b.name, a.name)
      : NATURAL_COLLATOR.compare(a.name, b.name)
  )

  files.sort((a, b) => {
    if (mode === 'mtime-desc') {
      return (b.mtimeMs ?? 0) - (a.mtimeMs ?? 0) || NATURAL_COLLATOR.compare(a.name, b.name)
    }
    if (mode === 'name-desc') {
      return NATURAL_COLLATOR.compare(b.name, a.name)
    }
    return NATURAL_COLLATOR.compare(a.name, b.name)
  })

  return [...folders, ...files]
}

interface FlatRow {
  node: FileTreeNode
  depth: number
  parentRelDir: string
}

function flattenVisible(
  nodes: FileTreeNode[],
  expanded: Set<string>,
  depth = 0,
  parentRelDir = ''
): FlatRow[] {
  const rows: FlatRow[] = []
  for (const node of nodes) {
    rows.push({ node, depth, parentRelDir })
    if (node.type === 'folder' && expanded.has(node.relPath) && node.children) {
      rows.push(...flattenVisible(node.children, expanded, depth + 1, node.relPath))
    }
  }
  return rows
}

export function FileTree({
  language,
  tree,
  activeNoteRelPath,
  expandedFolders,
  onToggleFolder,
  onEnsureExpanded,
  onCollapseAll,
  onOpenNote,
  onCreateNote,
  onCreateFolder,
  onRenameItem,
  onRequestDelete,
  onOpenContextMenu,
  externalCreateCommand,
  externalRenameCommand
}: FileTreeProps) {
  const t = getMessages(language).fileTree
  const [sortMode, setSortMode] = useState<TreeSortMode>('name-asc')
  const [focusedRelPath, setFocusedRelPath] = useState<string | null>(activeNoteRelPath)
  const [creating, setCreating] = useState<CreatingDraft | null>(null)
  const [renamingRelPath, setRenamingRelPath] = useState<string | null>(null)
  const [draftName, setDraftName] = useState('')
  const [inlineError, setInlineError] = useState<string | null>(null)

  const scrollRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const submittingRef = useRef(false)

  const sortedTree = useMemo(() => sortTreeNodes(tree, sortMode), [tree, sortMode])
  const flatRows = useMemo(
    () => flattenVisible(sortedTree, expandedFolders),
    [sortedTree, expandedFolders]
  )

  useEffect(() => {
    if (activeNoteRelPath) {
      setFocusedRelPath(activeNoteRelPath)
      requestAnimationFrame(() => {
        const el = scrollRef.current?.querySelector<HTMLElement>(
          `[data-rel-path="${CSS.escape(activeNoteRelPath)}"]`
        )
        el?.scrollIntoView({ block: 'nearest' })
      })
    }
  }, [activeNoteRelPath])

  useEffect(() => {
    if (!externalCreateCommand) return
    startCreate(externalCreateCommand.kind, externalCreateCommand.parentRelDir)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalCreateCommand])

  useEffect(() => {
    if (!externalRenameCommand) return
    startRename(externalRenameCommand.relPath)
  }, [externalRenameCommand])

  useEffect(() => {
    if ((creating || renamingRelPath) && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [creating, renamingRelPath])

  function startCreate(kind: 'file' | 'folder', parentRelDir = ''): void {
    if (parentRelDir) {
      onEnsureExpanded(parentRelDir)
    }
    setRenamingRelPath(null)
    setCreating({ kind, parentRelDir })
    setDraftName(kind === 'file' ? t.defaultNoteName : t.defaultFolderName)
    setInlineError(null)
  }

  function startRename(relPath: string): void {
    const base = relPath.split('/').pop() ?? relPath
    const isMd = base.toLowerCase().endsWith('.md')
    setCreating(null)
    setRenamingRelPath(relPath)
    setDraftName(isMd ? base.slice(0, -3) : base)
    setInlineError(null)
  }

  function cancelInline(): void {
    setCreating(null)
    setRenamingRelPath(null)
    setDraftName('')
    setInlineError(null)
  }

  async function commitInline(): Promise<void> {
    if (submittingRef.current) return
    const trimmed = draftName.trim()
    const candidate =
      creating?.kind === 'file' && trimmed.toLowerCase().endsWith('.md')
        ? trimmed.slice(0, -3)
        : renamingRelPath &&
            renamingRelPath.toLowerCase().endsWith('.md') &&
            trimmed.toLowerCase().endsWith('.md')
          ? trimmed.slice(0, -3)
          : trimmed

    const check = validateFileName(candidate, language)
    if (!check.valid) {
      setInlineError(check.error ?? t.invalidName)
      return
    }

    submittingRef.current = true
    try {
      if (creating) {
        const res =
          creating.kind === 'file'
            ? await onCreateNote(creating.parentRelDir, candidate)
            : await onCreateFolder(creating.parentRelDir, candidate)
        if (!res.ok) {
          setInlineError(res.error ?? t.createFailed)
          return
        }
        cancelInline()
        if (creating.kind === 'file' && res.relPath) {
          onOpenNote(res.relPath)
        } else if (creating.kind === 'folder' && res.relPath) {
          onEnsureExpanded(res.relPath)
        }
      } else if (renamingRelPath) {
        const res = await onRenameItem(renamingRelPath, candidate)
        if (!res.ok) {
          setInlineError(res.error ?? t.renameFailed)
          return
        }
        cancelInline()
        if (res.newRelPath) {
          setFocusedRelPath(res.newRelPath)
        }
      }
    } finally {
      submittingRef.current = false
    }
  }

  const cycleSort = (): void => {
    setSortMode((prev) =>
      prev === 'name-asc' ? 'name-desc' : prev === 'name-desc' ? 'mtime-desc' : 'name-asc'
    )
  }

  const sortTitle =
    sortMode === 'name-asc'
      ? t.sortAsc
      : sortMode === 'name-desc'
        ? t.sortDesc
        : t.sortMtime

  const handleTreeKeyDown = (e: React.KeyboardEvent<HTMLDivElement>): void => {
    if (creating || renamingRelPath) return
    if (flatRows.length === 0) return

    const currentIdx = flatRows.findIndex((r) => r.node.relPath === focusedRelPath)
    const idx = currentIdx === -1 ? 0 : currentIdx
    const current = flatRows[idx]

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const next = flatRows[Math.min(flatRows.length - 1, idx + 1)]
      if (next) setFocusedRelPath(next.node.relPath)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const prev = flatRows[Math.max(0, idx - 1)]
      if (prev) setFocusedRelPath(prev.node.relPath)
    } else if (e.key === 'ArrowRight' && current) {
      e.preventDefault()
      if (current.node.type === 'folder') {
        if (!expandedFolders.has(current.node.relPath)) {
          onToggleFolder(current.node.relPath)
        } else if (current.node.children && current.node.children.length > 0) {
          const nextRow = flatRows[idx + 1]
          if (nextRow) setFocusedRelPath(nextRow.node.relPath)
        }
      }
    } else if (e.key === 'ArrowLeft' && current) {
      e.preventDefault()
      if (current.node.type === 'folder' && expandedFolders.has(current.node.relPath)) {
        onToggleFolder(current.node.relPath)
      } else if (current.parentRelDir) {
        setFocusedRelPath(current.parentRelDir)
      }
    } else if (e.key === 'Enter' && current) {
      e.preventDefault()
      if (current.node.type === 'file') {
        onOpenNote(current.node.relPath)
      } else {
        onToggleFolder(current.node.relPath)
      }
    } else if (e.key === 'F2' && current) {
      e.preventDefault()
      startRename(current.node.relPath)
    } else if (e.key === 'Delete' && current) {
      e.preventDefault()
      onRequestDelete(current.node.relPath, current.node.type)
    }
  }

  const renderInlineCreateRow = (depth: number) => {
    if (!creating) return null
    return (
      <div key="__creating__">
        <div className="tree-row" style={{ paddingLeft: `${8 + depth * 16}px` }}>
          <span className="tree-chevron" />
          <span className="tree-item-icon">
            {creating.kind === 'folder' ? <Folder size={14} /> : <FileText size={14} />}
          </span>
          <div className="tree-inline-input-wrap">
            <input
              ref={inputRef}
              className={`tree-inline-input${inlineError ? ' is-error' : ''}`}
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value)
                setInlineError(null)
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  void commitInline()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  cancelInline()
                }
              }}
              onBlur={() => cancelInline()}
            />
          </div>
        </div>
        {inlineError && <div className="tree-inline-error">{inlineError}</div>}
      </div>
    )
  }

  const renderNodes = (nodes: FileTreeNode[], depth: number, parentRelDir: string) => {
    return (
      <>
        {creating && creating.parentRelDir === parentRelDir && renderInlineCreateRow(depth)}
        {nodes.map((node) => {
          const isFolder = node.type === 'folder'
          const isExpanded = isFolder && expandedFolders.has(node.relPath)
          const isActive = !isFolder && activeNoteRelPath === node.relPath
          const isFocused = focusedRelPath === node.relPath
          const isRenaming = renamingRelPath === node.relPath
          const displayLabel = isFolder ? node.name : node.name.replace(/\.md$/i, '')

          return (
            <div key={node.relPath}>
              <div
                data-rel-path={node.relPath}
                className={`tree-row${isActive ? ' is-active' : ''}${isFocused ? ' is-focused' : ''}`}
                style={{ paddingLeft: `${8 + depth * 16}px` }}
                onClick={(e) => {
                  e.stopPropagation()
                  setFocusedRelPath(node.relPath)
                  if (isRenaming) return
                  if (isFolder) {
                    onToggleFolder(node.relPath)
                  } else {
                    onOpenNote(node.relPath)
                  }
                }}
                onContextMenu={(e) => {
                  e.preventDefault()
                  e.stopPropagation()
                  setFocusedRelPath(node.relPath)
                  onOpenContextMenu({
                    x: e.clientX,
                    y: e.clientY,
                    kind: node.type,
                    relPath: node.relPath
                  })
                }}
              >
                <span className="tree-chevron">
                  {isFolder ? (
                    isExpanded ? (
                      <ChevronDown size={13} />
                    ) : (
                      <ChevronRight size={13} />
                    )
                  ) : null}
                </span>

                <span className="tree-item-icon">
                  {isFolder ? (
                    isExpanded ? (
                      <FolderOpen size={14} />
                    ) : (
                      <Folder size={14} />
                    )
                  ) : (
                    <FileText size={14} />
                  )}
                </span>

                {isRenaming ? (
                  <div
                    className="tree-inline-input-wrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      ref={inputRef}
                      className={`tree-inline-input${inlineError ? ' is-error' : ''}`}
                      value={draftName}
                      onChange={(e) => {
                        setDraftName(e.target.value)
                        setInlineError(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          void commitInline()
                        } else if (e.key === 'Escape') {
                          e.preventDefault()
                          cancelInline()
                        }
                      }}
                      onBlur={() => cancelInline()}
                    />
                  </div>
                ) : (
                  <span className="tree-label" title={node.relPath}>
                    {displayLabel}
                  </span>
                )}
              </div>

              {isRenaming && inlineError && (
                <div className="tree-inline-error">{inlineError}</div>
              )}

              {isFolder && isExpanded && (
                <div>{renderNodes(node.children ?? [], depth + 1, node.relPath)}</div>
              )}
            </div>
          )
        })}
      </>
    )
  }

  return (
    <>
      <div className="tree-toolbar">
        <div className="tree-toolbar-group">
          <button
            type="button"
            className="icon-btn"
            title={t.newNote}
            onClick={() => startCreate('file', '')}
          >
            <FilePlus size={15} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t.newFolder}
            onClick={() => startCreate('folder', '')}
          >
            <FolderPlus size={15} />
          </button>
        </div>

        <div className="tree-toolbar-group">
          <button
            type="button"
            className="icon-btn"
            title={sortTitle}
            onClick={cycleSort}
          >
            <ArrowUpDown size={14} />
          </button>
          <button
            type="button"
            className="icon-btn"
            title={t.collapseAll}
            onClick={onCollapseAll}
          >
            <ChevronsDownUp size={15} />
          </button>
        </div>
      </div>

      <div
        ref={scrollRef}
        className="tree-scroll"
        tabIndex={0}
        onKeyDown={handleTreeKeyDown}
        onContextMenu={(e) => {
          e.preventDefault()
          onOpenContextMenu({
            x: e.clientX,
            y: e.clientY,
            kind: 'root',
            relPath: ''
          })
        }}
      >
        {sortedTree.length === 0 && !creating ? (
          <div className="tree-empty-hint">{t.emptyHint}</div>
        ) : (
          renderNodes(sortedTree, 0, '')
        )}
      </div>
    </>
  )
}
