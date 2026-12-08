import { autocompletion } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { markdown, markdownKeymap, markdownLanguage } from '@codemirror/lang-markdown'
import { bracketMatching, indentOnInput } from '@codemirror/language'
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search'
import { Compartment, type Extension } from '@codemirror/state'
import { drawSelection, dropCursor, EditorView, keymap } from '@codemirror/view'
import type { ThemeMode } from '@shared/types'
import { resolveCodeLanguage } from './codeHighlight'
import { tagCompletionSource, wikiLinkCompletionSource } from './completions'
import {
  composingStateField,
  type EditorCallbacks,
  editorCallbacksFacet,
  setComposingEffect,
  vaultContextField
} from './editorState'
import { createBlockLivePreviewField } from './livePreviewBlocks'
import { inlineLivePreviewPlugin } from './livePreviewInline'
import { createEditorTheme } from './theme'

export interface EditorCompartments {
  theme: Compartment
  livePreview: Compartment
  callbacks: Compartment
}

export function createEditorCompartments(): EditorCompartments {
  return {
    theme: new Compartment(),
    livePreview: new Compartment(),
    callbacks: new Compartment()
  }
}

const blockLivePreviewField = createBlockLivePreviewField(true)

export function getLivePreviewExtension(enabled: boolean): Extension {
  if (!enabled) {
    return []
  }
  return [blockLivePreviewField, inlineLivePreviewPlugin]
}

export function buildEditorExtensions(options: {
  compartments: EditorCompartments
  theme: ThemeMode
  livePreview: boolean
  callbacks: EditorCallbacks
  onSaveShortcut: () => void
  onDocChanged: (doc: string) => void
  onScrollChanged: (scrollTop: number) => void
}): Extension[] {
  const {
    compartments,
    theme,
    livePreview,
    callbacks,
    onSaveShortcut,
    onDocChanged,
    onScrollChanged
  } = options

  return [
    history(),
    drawSelection(),
    dropCursor(),
    indentOnInput(),
    bracketMatching(),
    highlightSelectionMatches(),
    EditorView.lineWrapping,
    vaultContextField,
    composingStateField,
    compartments.callbacks.of(editorCallbacksFacet.of(callbacks)),
    compartments.theme.of(createEditorTheme(theme)),
    markdown({
      base: markdownLanguage,
      codeLanguages: resolveCodeLanguage
    }),
    autocompletion({
      override: [wikiLinkCompletionSource, tagCompletionSource],
      activateOnTyping: true,
      icons: false
    }),
    compartments.livePreview.of(getLivePreviewExtension(livePreview)),
    keymap.of([
      {
        key: 'Mod-s',
        run: () => {
          onSaveShortcut()
          return true
        }
      },
      indentWithTab,
      ...markdownKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      ...searchKeymap
    ]),
    EditorView.domEventHandlers({
      compositionstart(_event, view) {
        view.dispatch({ effects: setComposingEffect.of(true) })
        return false
      },
      compositionend(_event, view) {
        view.dispatch({ effects: setComposingEffect.of(false) })
        return false
      },
      scroll(_event, view) {
        onScrollChanged(view.scrollDOM.scrollTop)
        return false
      }
    }),
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        onDocChanged(update.state.doc.toString())
      }
    })
  ]
}
