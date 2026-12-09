import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef
} from 'react'
import { parseFrontmatter } from '@shared/markdownParser'
import type { ThemeMode, UILanguage, VaultIndexSnapshot } from '@shared/types'
import {
  type EditorCallbacks,
  editorCallbacksFacet,
  setVaultContextEffect
} from './editorState'
import {
  buildEditorExtensions,
  createEditorCompartments,
  getLivePreviewExtension
} from './extensions'
import { createEditorTheme } from './theme'

export interface MarkdownEditorHandle {
  scrollToLine: (line: number) => void
  focus: () => void
}

function getInitialSelectionAnchor(content: string): number {
  const fm = parseFrontmatter(content.slice(0, Math.min(content.length, 32768)))
  if (!fm) return 0
  let pos = 0
  let lineNum = 1
  while (pos < content.length && lineNum <= fm.endLine) {
    const nl = content.indexOf('\n', pos)
    if (nl === -1) return content.length
    pos = nl + 1
    lineNum++
  }
  const nextNl = content.indexOf('\n', pos)
  const nextLineEnd = nextNl === -1 ? content.length : nextNl
  if (content.slice(pos, nextLineEnd).trim() === '' && nextNl !== -1) {
    return Math.min(content.length, nextNl + 1)
  }
  return Math.min(content.length, pos)
}

interface MarkdownEditorProps {
  noteRelPath: string
  initialContent: string
  /** Incrementing token to force reload state (e.g., external reload) */
  loadVersion: number
  initialScrollTop?: number
  theme: ThemeMode
  language: UILanguage
  livePreview: boolean
  index: VaultIndexSnapshot
  callbacks: EditorCallbacks
  onChange: (nextContent: string) => void
  onSaveShortcut: () => void
  onScrollChange: (noteRelPath: string, scrollTop: number) => void
}

export const MarkdownEditor = forwardRef<MarkdownEditorHandle, MarkdownEditorProps>(
  function MarkdownEditor(
    {
      noteRelPath,
      initialContent,
      loadVersion,
      initialScrollTop = 0,
      theme,
      language,
      livePreview,
      index,
      callbacks,
      onChange,
      onSaveShortcut,
      onScrollChange
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const viewRef = useRef<EditorView | null>(null)
    const compartmentsRef = useRef(createEditorCompartments())
    const activePathRef = useRef(noteRelPath)

    const onChangeRef = useRef(onChange)
    onChangeRef.current = onChange
    const onSaveRef = useRef(onSaveShortcut)
    onSaveRef.current = onSaveShortcut
    const onScrollRef = useRef(onScrollChange)
    onScrollRef.current = onScrollChange
    const callbacksRef = useRef(callbacks)
    callbacksRef.current = callbacks
    const indexRef = useRef(index)
    indexRef.current = index
    const themeRef = useRef(theme)
    themeRef.current = theme
    const languageRef = useRef(language)
    languageRef.current = language
    const livePreviewRef = useRef(livePreview)
    livePreviewRef.current = livePreview

    useImperativeHandle(
      ref,
      () => ({
        scrollToLine(line: number) {
          const view = viewRef.current
          if (!view) return
          const clampedLine = Math.max(1, Math.min(line, view.state.doc.lines))
          const lineInfo = view.state.doc.line(clampedLine)
          view.dispatch({
            selection: { anchor: lineInfo.from },
            effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' })
          })
          view.focus()
        },
        focus() {
          viewRef.current?.focus()
        }
      }),
      []
    )

    // Mount single EditorView once
    useEffect(() => {
      if (!containerRef.current) return

      const extensions = buildEditorExtensions({
        compartments: compartmentsRef.current,
        theme: themeRef.current,
        livePreview: livePreviewRef.current,
        callbacks: callbacksRef.current,
        onSaveShortcut: () => onSaveRef.current(),
        onDocChanged: (doc) => onChangeRef.current(doc),
        onScrollChanged: (top) => onScrollRef.current(activePathRef.current, top)
      })

      const state = EditorState.create({
        doc: initialContent,
        selection: { anchor: getInitialSelectionAnchor(initialContent) },
        extensions
      })

      const view = new EditorView({
        state,
        parent: containerRef.current
      })
      viewRef.current = view

      view.dispatch({
        effects: setVaultContextEffect.of({
          index: indexRef.current,
          noteRelPath: activePathRef.current,
          language: languageRef.current
        })
      })

      if (initialScrollTop > 0) {
        requestAnimationFrame(() => {
          view.scrollDOM.scrollTop = initialScrollTop
        })
      }

      return () => {
        view.destroy()
        viewRef.current = null
      }
      // Intentionally mount once; note switching swaps EditorState below
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    // Swap fresh EditorState when switching notes or forcing external reload
    const prevKeyRef = useRef<string>(`${noteRelPath}::${loadVersion}`)
    useEffect(() => {
      const view = viewRef.current
      const nextKey = `${noteRelPath}::${loadVersion}`
      activePathRef.current = noteRelPath
      if (!view || prevKeyRef.current === nextKey) return
      prevKeyRef.current = nextKey

      const extensions = buildEditorExtensions({
        compartments: compartmentsRef.current,
        theme: themeRef.current,
        livePreview: livePreviewRef.current,
        callbacks: callbacksRef.current,
        onSaveShortcut: () => onSaveRef.current(),
        onDocChanged: (doc) => onChangeRef.current(doc),
        onScrollChanged: (top) => onScrollRef.current(activePathRef.current, top)
      })

      const nextState = EditorState.create({
        doc: initialContent,
        selection: { anchor: getInitialSelectionAnchor(initialContent) },
        extensions
      })
      view.setState(nextState)
      view.dispatch({
        effects: setVaultContextEffect.of({
          index: indexRef.current,
          noteRelPath,
          language: languageRef.current
        })
      })

      requestAnimationFrame(() => {
        view.scrollDOM.scrollTop = initialScrollTop
      })
    }, [noteRelPath, loadVersion, initialContent, initialScrollTop])

    // Sync theme compartment
    useEffect(() => {
      const view = viewRef.current
      if (!view) return
      view.dispatch({
        effects: compartmentsRef.current.theme.reconfigure(createEditorTheme(theme))
      })
    }, [theme])

    // Sync live preview / source mode compartment without losing undo history
    useEffect(() => {
      const view = viewRef.current
      if (!view) return
      view.dispatch({
        effects: compartmentsRef.current.livePreview.reconfigure(getLivePreviewExtension(livePreview))
      })
    }, [livePreview])

    // Sync callbacks compartment
    useEffect(() => {
      const view = viewRef.current
      if (!view) return
      view.dispatch({
        effects: compartmentsRef.current.callbacks.reconfigure(editorCallbacksFacet.of(callbacks))
      })
    }, [callbacks])

    // Sync vault index context & language
    useEffect(() => {
      const view = viewRef.current
      if (!view) return
      view.dispatch({
        effects: setVaultContextEffect.of({
          index,
          noteRelPath,
          language
        })
      })
    }, [index, noteRelPath, language])

    return <div ref={containerRef} className="editor-codemirror-host" />
  }
)
