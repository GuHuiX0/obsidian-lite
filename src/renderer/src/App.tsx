import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { validateFileName } from '@shared/markdownParser'
import { BacklinksPanel } from './components/BacklinksPanel'
import { ConfirmDialog } from './components/ConfirmDialog'
import { ConflictBanner } from './components/ConflictBanner'
import { ContextMenu, type ContextMenuTarget } from './components/ContextMenu'
import { EmptyState } from './components/EmptyState'
import { QuickSwitcher } from './components/QuickSwitcher'
import { SettingsPopover } from './components/SettingsPopover'
import { Sidebar, type SidebarTab } from './components/Sidebar'
import { TitleBar } from './components/TitleBar'
import { VaultSwitcherModal } from './components/VaultSwitcherModal'
import type { EditorCallbacks } from './editor/editorState'
import { MarkdownEditor, type MarkdownEditorHandle } from './editor/MarkdownEditor'
import { useVault } from './hooks/useVault'
import { getMessages } from './i18n'

export function App() {
  const editorRef = useRef<MarkdownEditorHandle | null>(null)
  const vault = useVault(editorRef)
  const language = vault.settings.language
  const m = getMessages(language)

  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sidebarTab, setSidebarTab] = useState<SidebarTab>('files')
  const [selectedTag, setSelectedTag] = useState<string | null>(null)
  const [quickSwitcherOpen, setQuickSwitcherOpen] = useState(false)
  const [vaultSwitcherOpen, setVaultSwitcherOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [contextMenu, setContextMenu] = useState<ContextMenuTarget | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<{
    relPath: string
    kind: 'file' | 'folder'
  } | null>(null)

  const [createCmd, setCreateCmd] = useState<{
    seq: number
    kind: 'file' | 'folder'
    parentRelDir: string
  } | null>(null)
  const [renameCmd, setRenameCmd] = useState<{
    seq: number
    relPath: string
  } | null>(null)
  const cmdSeqRef = useRef(1)

  const triggerCreate = useCallback((kind: 'file' | 'folder', parentRelDir = '') => {
    setSidebarOpen(true)
    setSidebarTab('files')
    setCreateCmd({ seq: cmdSeqRef.current++, kind, parentRelDir })
  }, [])

  const triggerRename = useCallback((relPath: string) => {
    setSidebarOpen(true)
    setSidebarTab('files')
    setRenameCmd({ seq: cmdSeqRef.current++, relPath })
  }, [])

  const handleOpenExternalUrl = useCallback(
    (url: string) => {
      if (/^https?:\/\//i.test(url)) {
        window.open(url, '_blank', 'noopener,noreferrer')
        return
      }
      // Treat relative `.md` markdown links inside the vault as internal navigation
      if (url.toLowerCase().endsWith('.md') || !url.includes(':')) {
        const [pathPart, hashPart] = url.split('#')
        void vault.openWikiLink(pathPart, hashPart)
      }
    },
    [vault]
  )

  const handleTagClick = useCallback((tag: string) => {
    setSidebarOpen(true)
    setSidebarTab('tags')
    setSelectedTag(tag)
  }, [])

  const editorCallbacks = useMemo<EditorCallbacks>(
    () => ({
      onOpenWikiLink: (target, heading) => {
        void vault.openWikiLink(target, heading)
      },
      onOpenExternalUrl: handleOpenExternalUrl,
      onTagClick: handleTagClick,
      onNotify: (msg) => vault.addToast(msg)
    }),
    [handleOpenExternalUrl, handleTagClick, vault]
  )

  const handleEnsureExpanded = useCallback(
    (relPath: string) => {
      if (!vault.expandedFolders.has(relPath)) {
        vault.toggleFolder(relPath)
      }
    },
    [vault]
  )

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault()
        setVaultSwitcherOpen((v) => !v)
      } else if (mod && e.key.toLowerCase() === 'o') {
        e.preventDefault()
        if (vault.vaultPath) setQuickSwitcherOpen((v) => !v)
      } else if (mod && e.key.toLowerCase() === 'e') {
        e.preventDefault()
        void vault.updateSettings({ livePreview: !vault.settings.livePreview })
      } else if (mod && e.key === '\\') {
        e.preventDefault()
        setSidebarOpen((v) => !v)
      } else if (mod && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        if (vault.vaultPath) triggerCreate('file', '')
      } else if (e.altKey && e.key === 'ArrowLeft') {
        e.preventDefault()
        void vault.goBack()
      } else if (e.altKey && e.key === 'ArrowRight') {
        e.preventDefault()
        void vault.goForward()
      }
    }

    const onMouseDown = (e: MouseEvent): void => {
      if (e.button === 3) {
        e.preventDefault()
        void vault.goBack()
      } else if (e.button === 4) {
        e.preventDefault()
        void vault.goForward()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('mousedown', onMouseDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('mousedown', onMouseDown)
    }
  }, [triggerCreate, vault])

  return (
    <div className="app-shell">
      <TitleBar
        language={language}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((v) => !v)}
        canGoBack={vault.canGoBack}
        canGoForward={vault.canGoForward}
        onGoBack={() => void vault.goBack()}
        onGoForward={() => void vault.goForward()}
        activeNoteRelPath={vault.activeNote?.relPath ?? null}
        saveStatus={vault.saveStatus}
        livePreview={vault.settings.livePreview}
        onToggleLivePreview={() =>
          void vault.updateSettings({ livePreview: !vault.settings.livePreview })
        }
        onOpenQuickSwitcher={() => {
          if (vault.vaultPath) setQuickSwitcherOpen(true)
        }}
        settingsOpen={settingsOpen}
        onToggleSettings={() => setSettingsOpen((v) => !v)}
        isMaximized={vault.isMaximized}
      />

      <div className="workspace-body">
        {vault.vaultPath && (
          <Sidebar
            language={language}
            visible={sidebarOpen}
            activeTab={sidebarTab}
            onTabChange={setSidebarTab}
            vaultPath={vault.vaultPath}
            tree={vault.tree}
            index={vault.index}
            activeNoteRelPath={vault.activeNote?.relPath ?? null}
            expandedFolders={vault.expandedFolders}
            selectedTag={selectedTag}
            onSelectTag={setSelectedTag}
            onToggleFolder={vault.toggleFolder}
            onEnsureExpanded={handleEnsureExpanded}
            onCollapseAll={vault.collapseAllFolders}
            onOpenNote={(rel) => void vault.openNote(rel)}
            onCreateNote={(dir, name) => window.vaultApi.createNote(dir, name)}
            onCreateFolder={(dir, name) => window.vaultApi.createFolder(dir, name)}
            onRenameItem={vault.handleRenameItem}
            onRequestDelete={(relPath, kind) => setDeleteTarget({ relPath, kind })}
            onOpenContextMenu={setContextMenu}
            onOpenVaultSwitcher={() => setVaultSwitcherOpen(true)}
            externalCreateCommand={createCmd}
            externalRenameCommand={renameCmd}
          />
        )}

        <main className="editor-pane">
          {vault.conflict && (
            <ConflictBanner
              language={language}
              relPath={vault.conflict.relPath}
              onKeepMine={() => void vault.resolveConflictKeepMine()}
              onReloadDisk={vault.resolveConflictReloadDisk}
            />
          )}

          {vault.loading ? (
            <div className="empty-state">
              <div style={{ color: 'var(--text-muted)' }}>{m.loadingVault}</div>
            </div>
          ) : vault.vaultPath && vault.activeNote ? (
            <div className="editor-main-area">
              <MarkdownEditor
                ref={editorRef}
                noteRelPath={vault.activeNote.relPath}
                initialContent={vault.activeNote.content}
                loadVersion={vault.activeNote.loadVersion}
                initialScrollTop={vault.getCachedScroll(vault.activeNote.relPath)}
                theme={vault.settings.theme}
                language={language}
                livePreview={vault.settings.livePreview}
                index={vault.index}
                callbacks={editorCallbacks}
                onChange={vault.handleEditorChange}
                onSaveShortcut={() => void vault.flushSave()}
                onScrollChange={vault.handleScrollChange}
              />
              <BacklinksPanel
                language={language}
                backlinks={vault.backlinks}
                onOpenBacklink={(relPath, line) =>
                  void vault.openNote(relPath, { scrollToLine: line })
                }
              />
            </div>
          ) : (
            <EmptyState
              language={language}
              hasVault={Boolean(vault.vaultPath)}
              recentVaults={vault.recentVaults}
              onPickVault={() => void vault.pickAndOpenVault()}
              onOpenVaultSwitcher={() => setVaultSwitcherOpen(true)}
              onOpenRecentVault={(p) => void vault.openVault(p)}
              onCreateFirstNote={() => triggerCreate('file', '')}
            />
          )}
        </main>
      </div>

      {contextMenu && (
        <ContextMenu
          language={language}
          target={contextMenu}
          onClose={() => setContextMenu(null)}
          onNewNote={(dir) => triggerCreate('file', dir)}
          onNewFolder={(dir) => triggerCreate('folder', dir)}
          onRename={(relPath) => triggerRename(relPath)}
          onDelete={(relPath) =>
            setDeleteTarget({
              relPath,
              kind: contextMenu.kind === 'folder' ? 'folder' : 'file'
            })
          }
          onReveal={(relPath) => void window.vaultApi.revealItem(relPath)}
        />
      )}

      {quickSwitcherOpen && (
        <QuickSwitcher
          language={language}
          notes={vault.index.notes}
          onClose={() => setQuickSwitcherOpen(false)}
          onOpenNote={(relPath) => void vault.openNote(relPath)}
          onCreateNote={(name) => {
            const check = validateFileName(name, language)
            if (!check.valid) {
              vault.addToast(check.error ?? m.toasts.invalidFilename, true)
              return
            }
            void window.vaultApi.createNote('', name).then((res) => {
              if (res.ok && res.relPath) {
                void vault.openNote(res.relPath)
              } else {
                vault.addToast(res.error ?? m.toasts.createNoteFailed, true)
              }
            })
          }}
        />
      )}

      {vaultSwitcherOpen && (
        <VaultSwitcherModal
          language={language}
          currentVaultPath={vault.vaultPath}
          recentVaults={vault.recentVaults}
          onClose={() => setVaultSwitcherOpen(false)}
          onOpenVault={vault.openVault}
          onPickAndOpenVault={vault.pickAndOpenVault}
          onCreateVault={vault.createVault}
          onRemoveRecentVault={vault.removeRecentVault}
        />
      )}

      {settingsOpen && (
        <SettingsPopover
          settings={vault.settings}
          onUpdate={(partial) => void vault.updateSettings(partial)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          language={language}
          title={
            deleteTarget.kind === 'folder'
              ? m.confirm.deleteFolderTitle
              : m.confirm.deleteNoteTitle
          }
          description={m.confirm.deleteDesc(deleteTarget.relPath)}
          confirmLabel={m.confirm.deleteConfirm}
          danger
          onCancel={() => setDeleteTarget(null)}
          onConfirm={() => {
            const target = deleteTarget.relPath
            setDeleteTarget(null)
            void vault.handleDeleteItem(target)
          }}
        />
      )}

      {vault.toasts.length > 0 && (
        <div className="toast-stack" aria-live="polite">
          {vault.toasts.map((t) => (
            <div key={t.id} className={`toast-item${t.isError ? ' is-error' : ''}`}>
              {t.message}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
