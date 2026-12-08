import { useEffect, useState } from 'react'
import { Files, Hash } from './Icons'
import type { FileTreeNode, RenameResult, VaultIndexSnapshot } from '@shared/types'
import type { ContextMenuTarget } from './ContextMenu'
import { FileTree } from './FileTree'
import { TagPane } from './TagPane'

export type SidebarTab = 'files' | 'tags'

interface SidebarProps {
  visible: boolean
  activeTab: SidebarTab
  onTabChange: (tab: SidebarTab) => void
  vaultPath: string | null
  tree: FileTreeNode[]
  index: VaultIndexSnapshot
  activeNoteRelPath: string | null
  expandedFolders: Set<string>
  selectedTag: string | null
  onSelectTag: (tag: string | null) => void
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
  onSwitchVault: () => void
  externalCreateCommand?: { seq: number; kind: 'file' | 'folder'; parentRelDir: string } | null
  externalRenameCommand?: { seq: number; relPath: string } | null
}

const WIDTH_STORAGE_KEY = 'obsidian-lite:sidebar-width'

export function Sidebar({
  visible,
  activeTab,
  onTabChange,
  vaultPath,
  tree,
  index,
  activeNoteRelPath,
  expandedFolders,
  selectedTag,
  onSelectTag,
  onToggleFolder,
  onEnsureExpanded,
  onCollapseAll,
  onOpenNote,
  onCreateNote,
  onCreateFolder,
  onRenameItem,
  onRequestDelete,
  onOpenContextMenu,
  onSwitchVault,
  externalCreateCommand,
  externalRenameCommand
}: SidebarProps) {
  const [width, setWidth] = useState<number>(() => {
    const saved = Number(localStorage.getItem(WIDTH_STORAGE_KEY))
    return Number.isFinite(saved) && saved >= 180 && saved <= 460 ? saved : 260
  })
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    if (!dragging) return
    const onMove = (e: MouseEvent): void => {
      const next = Math.max(180, Math.min(460, Math.round(e.clientX)))
      setWidth(next)
      localStorage.setItem(WIDTH_STORAGE_KEY, String(next))
    }
    const onUp = (): void => setDragging(false)
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [dragging])

  if (!visible) return null

  const vaultName = vaultPath ? vaultPath.split(/[\\/]/).filter(Boolean).pop() ?? vaultPath : '未选择 Vault'

  return (
    <>
      <aside className="sidebar" style={{ width }}>
        <div className="sidebar-tabs">
          <button
            type="button"
            className={`sidebar-tab-btn${activeTab === 'files' ? ' is-active' : ''}`}
            onClick={() => onTabChange('files')}
          >
            <Files size={14} />
            <span>文件</span>
          </button>
          <button
            type="button"
            className={`sidebar-tab-btn${activeTab === 'tags' ? ' is-active' : ''}`}
            onClick={() => onTabChange('tags')}
          >
            <Hash size={14} />
            <span>标签 ({index.allTags.length})</span>
          </button>
        </div>

        <div className="sidebar-panel-content">
          {activeTab === 'files' ? (
            <FileTree
              tree={tree}
              activeNoteRelPath={activeNoteRelPath}
              expandedFolders={expandedFolders}
              onToggleFolder={onToggleFolder}
              onEnsureExpanded={onEnsureExpanded}
              onCollapseAll={onCollapseAll}
              onOpenNote={onOpenNote}
              onCreateNote={onCreateNote}
              onCreateFolder={onCreateFolder}
              onRenameItem={onRenameItem}
              onRequestDelete={onRequestDelete}
              onOpenContextMenu={onOpenContextMenu}
              externalCreateCommand={externalCreateCommand}
              externalRenameCommand={externalRenameCommand}
            />
          ) : (
            <TagPane
              tagTree={index.tagTree}
              notes={index.notes}
              selectedTag={selectedTag}
              onSelectTag={onSelectTag}
              onOpenNote={onOpenNote}
            />
          )}
        </div>

        <div className="sidebar-footer">
          <span className="vault-name-label" title={vaultPath ?? ''}>
            {vaultName}
          </span>
          <button type="button" className="vault-switch-btn" onClick={onSwitchVault}>
            切换 Vault
          </button>
        </div>
      </aside>

      <div
        className={`sidebar-resizer${dragging ? ' is-dragging' : ''}`}
        onMouseDown={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
      />
    </>
  )
}
