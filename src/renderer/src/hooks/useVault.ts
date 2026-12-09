import { useCallback, useEffect, useRef, useState } from 'react'
import {
  dirnamePosix,
  normalizeRelPath,
  resolveWikiTarget,
  stripMdExtension,
  validateFileName
} from '@shared/markdownParser'
import type {
  AppSettings,
  BacklinkItem,
  FileTreeNode,
  VaultIndexSnapshot
} from '@shared/types'
import { EMPTY_INDEX_SNAPSHOT } from '@renderer/editor/editorState'
import type { MarkdownEditorHandle } from '@renderer/editor/MarkdownEditor'
import { getMessages } from '@renderer/i18n'

export type SaveStatus = 'saved' | 'saving' | 'dirty' | 'conflict'

export interface ActiveNoteState {
  relPath: string
  content: string
  diskHash: string
  loadVersion: number
}

export interface ConflictState {
  relPath: string
  diskContent: string
  diskHash: string
}

export interface ToastMessage {
  id: number
  message: string
  isError?: boolean
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'zh',
  fontFamily: 'system',
  fontSize: 15,
  editorMaxWidth: 760,
  autoUpdateLinksOnRename: true,
  livePreview: true
}

function collectAncestorFolders(relPath: string): string[] {
  const parts = normalizeRelPath(relPath).split('/')
  const ancestors: string[] = []
  for (let i = 0; i < parts.length - 1; i++) {
    ancestors.push(parts.slice(0, i + 1).join('/'))
  }
  return ancestors
}

function findFirstNote(nodes: FileTreeNode[]): string | null {
  for (const node of nodes) {
    if (node.type === 'file') return node.relPath
  }
  for (const node of nodes) {
    if (node.type === 'folder' && node.children) {
      const found = findFirstNote(node.children)
      if (found) return found
    }
  }
  return null
}

function pickInitialNote(nodes: FileTreeNode[]): string | null {
  const welcome = nodes.find(
    (n) => n.type === 'file' && n.name.toLowerCase() === 'welcome.md'
  )
  if (welcome) return welcome.relPath
  return findFirstNote(nodes)
}

export function useVault(editorRef: React.RefObject<MarkdownEditorHandle | null>) {
  const [loading, setLoading] = useState(true)
  const [vaultPath, setVaultPath] = useState<string | null>(null)
  const [recentVaults, setRecentVaults] = useState<string[]>([])
  const [tree, setTree] = useState<FileTreeNode[]>([])
  const [index, setIndex] = useState<VaultIndexSnapshot>(EMPTY_INDEX_SNAPSHOT)
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set())
  const [activeNote, setActiveNote] = useState<ActiveNoteState | null>(null)
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved')
  const [conflict, setConflict] = useState<ConflictState | null>(null)
  const [backlinks, setBacklinks] = useState<BacklinkItem[]>([])
  const [isMaximized, setIsMaximized] = useState(false)
  const [toasts, setToasts] = useState<ToastMessage[]>([])

  // Navigation history
  const [history, setHistory] = useState<{ stack: string[]; idx: number }>({
    stack: [],
    idx: -1
  })

  const draftContentRef = useRef('')
  const lastSavedContentRef = useRef('')
  const activeNoteRef = useRef<ActiveNoteState | null>(null)
  activeNoteRef.current = activeNote
  const vaultPathRef = useRef<string | null>(null)
  vaultPathRef.current = vaultPath
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scrollCacheRef = useRef<Record<string, number>>({})
  const pendingScrollLineRef = useRef<number | null>(null)
  const toastSeqRef = useRef(1)

  const settingsLangRef = useRef(settings.language)
  settingsLangRef.current = settings.language

  const addToast = useCallback((message: string, isError = false) => {
    const id = toastSeqRef.current++
    setToasts((prev) => [...prev, { id, message, isError }])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 3200)
  }, [])

  const applyThemeAndTypography = useCallback((s: AppSettings) => {
    const root = document.documentElement
    root.dataset.theme = s.theme
    root.lang = s.language === 'en' ? 'en' : 'zh-CN'
    const familyVar =
      s.fontFamily === 'yahei'
        ? 'var(--font-yahei)'
        : s.fontFamily === 'mono'
          ? 'var(--font-mono)'
          : 'var(--font-system)'
    root.style.setProperty('--editor-font-family', familyVar)
    root.style.setProperty('--editor-font-size', `${s.fontSize}px`)
    root.style.setProperty('--editor-line-height', `${Math.round(s.fontSize * 1.65)}px`)
    root.style.setProperty('--editor-max-width', `${s.editorMaxWidth}px`)
  }, [])

  useEffect(() => {
    applyThemeAndTypography(settings)
  }, [settings, applyThemeAndTypography])

  const expandAncestors = useCallback((relPath: string) => {
    const ancestors = collectAncestorFolders(relPath)
    if (ancestors.length === 0) return
    setExpandedFolders((prev) => {
      let changed = false
      const next = new Set(prev)
      for (const a of ancestors) {
        if (!next.has(a)) {
          next.add(a)
          changed = true
        }
      }
      if (changed && vaultPathRef.current) {
        void window.vaultApi.saveExpandedFolders(vaultPathRef.current, [...next])
      }
      return changed ? next : prev
    })
  }, [])

  const flushSave = useCallback(
    async (forceOverwrite = false): Promise<boolean> => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      const current = activeNoteRef.current
      if (!current) return true
      const content = draftContentRef.current
      if (!forceOverwrite && content === lastSavedContentRef.current) {
        setSaveStatus('saved')
        return true
      }

      setSaveStatus('saving')
      const res = await window.vaultApi.saveNote(
        current.relPath,
        content,
        current.diskHash,
        forceOverwrite
      )

      if (res.ok && res.hash) {
        lastSavedContentRef.current = content
        setActiveNote((prev) =>
          prev && prev.relPath === current.relPath
            ? { ...prev, diskHash: res.hash! }
            : prev
        )
        setConflict(null)
        setSaveStatus('saved')
        return true
      }

      if (res.conflict) {
        setConflict({
          relPath: current.relPath,
          diskContent: res.conflict.diskContent,
          diskHash: res.conflict.diskHash
        })
        setSaveStatus('conflict')
        return false
      }

      addToast(
        getMessages(settingsLangRef.current).toasts.saveFailed(res.error ?? 'Unknown error'),
        true
      )
      setSaveStatus('dirty')
      return false
    },
    [addToast]
  )

  const openNote = useCallback(
    async (
      relPath: string,
      options?: { pushHistory?: boolean; scrollToLine?: number }
    ): Promise<boolean> => {
      const norm = normalizeRelPath(relPath)
      const current = activeNoteRef.current

      if (current && current.relPath === norm) {
        if (options?.scrollToLine) {
          editorRef.current?.scrollToLine(options.scrollToLine)
        }
        return true
      }

      if (current && draftContentRef.current !== lastSavedContentRef.current) {
        const saved = await flushSave()
        if (!saved) return false
      }

      try {
        const data = await window.vaultApi.readNote(norm)
        draftContentRef.current = data.content
        lastSavedContentRef.current = data.content
        pendingScrollLineRef.current = options?.scrollToLine ?? null

        setActiveNote((prev) => ({
          relPath: data.relPath,
          content: data.content,
          diskHash: data.hash,
          loadVersion: (prev?.loadVersion ?? 0) + 1
        }))
        setConflict(null)
        setSaveStatus('saved')
        expandAncestors(data.relPath)

        const bl = await window.vaultApi.getBacklinks(data.relPath)
        setBacklinks(bl)

        if (options?.pushHistory !== false) {
          setHistory((prev) => {
            const head = prev.stack[prev.idx]
            if (head === data.relPath) return prev
            const sliced = prev.stack.slice(0, prev.idx + 1)
            sliced.push(data.relPath)
            return { stack: sliced, idx: sliced.length - 1 }
          })
        }
        return true
      } catch (err) {
        addToast(
          getMessages(settingsLangRef.current).toasts.openNoteFailed(
            err instanceof Error ? err.message : String(err)
          ),
          true
        )
        return false
      }
    },
    [addToast, editorRef, expandAncestors, flushSave]
  )

  // Scroll to line after note switch completes
  useEffect(() => {
    if (!activeNote || pendingScrollLineRef.current === null) return
    const targetLine = pendingScrollLineRef.current
    pendingScrollLineRef.current = null
    requestAnimationFrame(() => {
      editorRef.current?.scrollToLine(targetLine)
    })
  }, [activeNote, editorRef])

  // Initial load & main process event subscriptions
  useEffect(() => {
    let mounted = true
    void (async () => {
      try {
        const init = await window.vaultApi.getInitialState()
        if (!mounted) return
        setVaultPath(init.vaultPath)
        setRecentVaults(init.recentVaults)
        setTree(init.tree)
        setIndex(init.index)
        setSettings(init.settings)
        setExpandedFolders(new Set(init.expandedFolders))
        setIsMaximized(init.isMaximized)
        applyThemeAndTypography(init.settings)

        if (init.vaultPath) {
          const first = pickInitialNote(init.tree)
          if (first) {
            await openNote(first)
          }
        }
      } finally {
        if (mounted) setLoading(false)
      }
    })()

    const unsubTree = window.vaultApi.onTreeChanged((nextTree) => {
      setTree(nextTree)
    })

    const unsubIndex = window.vaultApi.onIndexUpdated((nextIndex) => {
      setIndex(nextIndex)
      const current = activeNoteRef.current
      if (current) {
        void window.vaultApi.getBacklinks(current.relPath).then(setBacklinks)
      }
    })

    const unsubExternal = window.vaultApi.onExternalFileChanged((changedRelPath) => {
      const current = activeNoteRef.current
      if (!current || current.relPath.toLowerCase() !== changedRelPath.toLowerCase()) {
        return
      }
      const isDirty = draftContentRef.current !== lastSavedContentRef.current
      void window.vaultApi
        .readNote(current.relPath)
        .then((disk) => {
          if (disk.hash === current.diskHash) return
          if (!isDirty) {
            draftContentRef.current = disk.content
            lastSavedContentRef.current = disk.content
            setActiveNote((prev) =>
              prev && prev.relPath === current.relPath
                ? {
                    relPath: disk.relPath,
                    content: disk.content,
                    diskHash: disk.hash,
                    loadVersion: prev.loadVersion + 1
                  }
                : prev
            )
            setSaveStatus('saved')
          } else {
            setConflict({
              relPath: current.relPath,
              diskContent: disk.content,
              diskHash: disk.hash
            })
            setSaveStatus('conflict')
          }
        })
        .catch(() => undefined)
    })

    const unsubMax = window.vaultApi.onWindowMaximizedChanged((max) => {
      setIsMaximized(max)
    })

    return () => {
      mounted = false
      unsubTree()
      unsubIndex()
      unsubExternal()
      unsubMax()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const applyOpenedVault = useCallback(
    async (res: {
      vaultPath?: string
      tree?: FileTreeNode[]
      index?: VaultIndexSnapshot
      expandedFolders?: string[]
      recentVaults?: string[]
    }) => {
      if (!res.vaultPath) return
      setVaultPath(res.vaultPath)
      setTree(res.tree ?? [])
      setIndex(res.index ?? EMPTY_INDEX_SNAPSHOT)
      setExpandedFolders(new Set(res.expandedFolders ?? []))
      if (res.recentVaults) setRecentVaults(res.recentVaults)
      setActiveNote(null)
      setBacklinks([])
      setConflict(null)
      setSaveStatus('saved')
      setHistory({ stack: [], idx: -1 })
      scrollCacheRef.current = {}

      const first = pickInitialNote(res.tree ?? [])
      if (first) {
        await openNote(first)
      }
    },
    [openNote]
  )

  const openVault = useCallback(
    async (targetPath: string): Promise<boolean> => {
      if (activeNoteRef.current && draftContentRef.current !== lastSavedContentRef.current) {
        await flushSave()
      }
      const res = await window.vaultApi.openVault(targetPath)
      if (!res.ok || !res.vaultPath) {
        addToast(res.error ?? getMessages(settingsLangRef.current).toasts.openVaultFailed, true)
        return false
      }
      await applyOpenedVault(res)
      return true
    },
    [addToast, applyOpenedVault, flushSave]
  )

  const createVault = useCallback(
    async (parentDir: string, name: string) => {
      if (activeNoteRef.current && draftContentRef.current !== lastSavedContentRef.current) {
        await flushSave()
      }
      const res = await window.vaultApi.createVault(parentDir, name)
      if (!res.ok || !res.vaultPath) {
        return res
      }
      await applyOpenedVault(res)
      addToast(getMessages(settingsLangRef.current).toasts.createdVault(name.trim()))
      return res
    },
    [addToast, applyOpenedVault, flushSave]
  )

  const removeRecentVault = useCallback(async (targetPath: string) => {
    const next = await window.vaultApi.removeRecentVault(targetPath)
    setRecentVaults(next)
  }, [])

  const pickAndOpenVault = useCallback(async (): Promise<boolean> => {
    const picked = await window.vaultApi.pickVaultFolder()
    if (picked) {
      return openVault(picked)
    }
    return false
  }, [openVault])

  const handleEditorChange = useCallback(
    (nextContent: string) => {
      draftContentRef.current = nextContent
      if (nextContent === lastSavedContentRef.current) {
        setSaveStatus('saved')
        return
      }
      setSaveStatus((prev) => (prev === 'conflict' ? 'conflict' : 'dirty'))
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current)
      saveTimerRef.current = setTimeout(() => {
        void flushSave()
      }, 600)
    },
    [flushSave]
  )

  const resolveConflictKeepMine = useCallback(async () => {
    await flushSave(true)
    addToast(getMessages(settingsLangRef.current).toasts.overwroteMine)
  }, [addToast, flushSave])

  const resolveConflictReloadDisk = useCallback(() => {
    if (!conflict) return
    draftContentRef.current = conflict.diskContent
    lastSavedContentRef.current = conflict.diskContent
    setActiveNote((prev) =>
      prev && prev.relPath === conflict.relPath
        ? {
            relPath: conflict.relPath,
            content: conflict.diskContent,
            diskHash: conflict.diskHash,
            loadVersion: prev.loadVersion + 1
          }
        : prev
    )
    setConflict(null)
    setSaveStatus('saved')
    addToast(getMessages(settingsLangRef.current).toasts.reloadedDisk)
  }, [addToast, conflict])

  const toggleFolder = useCallback((relPath: string) => {
    setExpandedFolders((prev) => {
      const next = new Set(prev)
      if (next.has(relPath)) next.delete(relPath)
      else next.add(relPath)
      if (vaultPathRef.current) {
        void window.vaultApi.saveExpandedFolders(vaultPathRef.current, [...next])
      }
      return next
    })
  }, [])

  const collapseAllFolders = useCallback(() => {
    setExpandedFolders(new Set())
    if (vaultPathRef.current) {
      void window.vaultApi.saveExpandedFolders(vaultPathRef.current, [])
    }
  }, [])

  const updateSettings = useCallback(async (partial: Partial<AppSettings>) => {
    const next = await window.vaultApi.updateSettings(partial)
    setSettings(next)
  }, [])

  const openWikiLink = useCallback(
    async (target: string, heading?: string) => {
      const currentRel = activeNoteRef.current?.relPath ?? ''
      const resolved = resolveWikiTarget(target, currentRel, index.notes)

      if (resolved) {
        let scrollLine: number | undefined
        if (heading) {
          const meta = index.notes[resolved]
          const h = meta?.headings.find(
            (item) => item.text.toLowerCase() === heading.toLowerCase()
          )
          if (h) scrollLine = h.line
        }
        await openNote(resolved, { scrollToLine: scrollLine })
        return
      }

      // Unresolved link -> create note and open
      const clean = normalizeRelPath(target.replace(/^\.\//, ''))
      if (!clean) return
      const stemRaw = stripMdExtension(clean.split('/').pop() ?? '')
      const t = getMessages(settingsLangRef.current).toasts
      const validation = validateFileName(stemRaw, settingsLangRef.current)
      if (!validation.valid) {
        addToast(t.cannotCreateNote(target, validation.error ?? t.invalidFilename), true)
        return
      }
      const parentDir = dirnamePosix(clean)
      const res = await window.vaultApi.createNote(parentDir, stemRaw)
      if (!res.ok || !res.relPath) {
        addToast(res.error ?? t.createNoteFailed, true)
        return
      }
      addToast(t.createdNote(res.relPath))
      await openNote(res.relPath)
    },
    [addToast, index.notes, openNote]
  )

  const goBack = useCallback(async () => {
    if (history.idx <= 0) return
    const nextIdx = history.idx - 1
    const target = history.stack[nextIdx]
    const ok = await openNote(target, { pushHistory: false })
    if (ok) {
      setHistory((prev) => ({ ...prev, idx: nextIdx }))
    }
  }, [history, openNote])

  const goForward = useCallback(async () => {
    if (history.idx < 0 || history.idx >= history.stack.length - 1) return
    const nextIdx = history.idx + 1
    const target = history.stack[nextIdx]
    const ok = await openNote(target, { pushHistory: false })
    if (ok) {
      setHistory((prev) => ({ ...prev, idx: nextIdx }))
    }
  }, [history, openNote])

  const handleRenameItem = useCallback(
    async (relPath: string, newName: string) => {
      // Flush active note before renaming it or its ancestor folder
      if (
        activeNoteRef.current &&
        (activeNoteRef.current.relPath === relPath ||
          activeNoteRef.current.relPath.startsWith(`${relPath}/`)) &&
        draftContentRef.current !== lastSavedContentRef.current
      ) {
        await flushSave()
      }

      const res = await window.vaultApi.renameItem(
        relPath,
        newName,
        settings.autoUpdateLinksOnRename
      )
      if (!res.ok || !res.newRelPath) {
        return res
      }

      const newRel = res.newRelPath
      // Update activeNote path or reload if links inside active note were updated
      const current = activeNoteRef.current
      if (current) {
        let targetActivePath = current.relPath
        if (current.relPath === relPath) {
          targetActivePath = newRel
        } else if (current.relPath.startsWith(`${relPath}/`)) {
          targetActivePath = `${newRel}${current.relPath.slice(relPath.length)}`
        }

        if (targetActivePath !== current.relPath) {
          const data = await window.vaultApi.readNote(targetActivePath)
          draftContentRef.current = data.content
          lastSavedContentRef.current = data.content
          setActiveNote((prev) => ({
            relPath: data.relPath,
            content: data.content,
            diskHash: data.hash,
            loadVersion: (prev?.loadVersion ?? 0) + 1
          }))
          setBacklinks(await window.vaultApi.getBacklinks(data.relPath))
        } else if ((res.updatedLinksCount ?? 0) > 0) {
          const data = await window.vaultApi.readNote(current.relPath)
          if (data.hash !== current.diskHash) {
            draftContentRef.current = data.content
            lastSavedContentRef.current = data.content
            setActiveNote((prev) => ({
              relPath: data.relPath,
              content: data.content,
              diskHash: data.hash,
              loadVersion: (prev?.loadVersion ?? 0) + 1
            }))
          }
        }
      }

      // Update history stack paths
      setHistory((prev) => ({
        ...prev,
        stack: prev.stack.map((item) => {
          if (item === relPath) return newRel
          if (item.startsWith(`${relPath}/`)) return `${newRel}${item.slice(relPath.length)}`
          return item
        })
      }))

      if ((res.updatedLinksCount ?? 0) > 0) {
        addToast(getMessages(settingsLangRef.current).toasts.renamedWithLinks(res.updatedLinksCount!))
      }
      return res
    },
    [addToast, flushSave, settings.autoUpdateLinksOnRename]
  )

  const handleDeleteItem = useCallback(
    async (relPath: string) => {
      const t = getMessages(settingsLangRef.current).toasts
      const res = await window.vaultApi.deleteItem(relPath)
      if (!res.ok) {
        addToast(res.error ?? t.deleteFailed, true)
        return false
      }
      const current = activeNoteRef.current
      if (
        current &&
        (current.relPath === relPath || current.relPath.startsWith(`${relPath}/`))
      ) {
        setActiveNote(null)
        setBacklinks([])
        setConflict(null)
        setSaveStatus('saved')
        draftContentRef.current = ''
        lastSavedContentRef.current = ''
      }
      addToast(t.movedToTrash)
      return true
    },
    [addToast]
  )

  const handleScrollChange = useCallback((relPath: string, scrollTop: number) => {
    scrollCacheRef.current[relPath] = scrollTop
  }, [])

  const getCachedScroll = useCallback((relPath: string) => {
    return scrollCacheRef.current[relPath] ?? 0
  }, [])

  return {
    loading,
    vaultPath,
    recentVaults,
    tree,
    index,
    settings,
    expandedFolders,
    activeNote,
    saveStatus,
    conflict,
    backlinks,
    isMaximized,
    toasts,
    canGoBack: history.idx > 0,
    canGoForward: history.idx >= 0 && history.idx < history.stack.length - 1,
    addToast,
    openVault,
    createVault,
    removeRecentVault,
    pickAndOpenVault,
    openNote,
    openWikiLink,
    flushSave,
    handleEditorChange,
    resolveConflictKeepMine,
    resolveConflictReloadDisk,
    toggleFolder,
    collapseAllFolders,
    updateSettings,
    handleRenameItem,
    handleDeleteItem,
    goBack,
    goForward,
    handleScrollChange,
    getCachedScroll
  }
}
