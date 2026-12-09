import { Facet, StateEffect, StateField } from '@codemirror/state'
import type { UILanguage, VaultIndexSnapshot } from '@shared/types'

export interface VaultEditorContext {
  index: VaultIndexSnapshot
  noteRelPath: string
  language: UILanguage
}

export interface EditorCallbacks {
  onOpenWikiLink: (target: string, heading?: string) => void
  onOpenExternalUrl: (url: string) => void
  onTagClick: (tag: string) => void
  onNotify?: (message: string) => void
}

export const EMPTY_INDEX_SNAPSHOT: VaultIndexSnapshot = {
  notes: {},
  attachments: [],
  tagTree: [],
  allTags: []
}

export const setVaultContextEffect = StateEffect.define<VaultEditorContext>()
export const setComposingEffect = StateEffect.define<boolean>()

export const vaultContextField = StateField.define<VaultEditorContext>({
  create: () => ({
    index: EMPTY_INDEX_SNAPSHOT,
    noteRelPath: '',
    language: 'zh'
  }),
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setVaultContextEffect)) {
        return effect.value
      }
    }
    return value
  }
})

export const composingStateField = StateField.define<boolean>({
  create: () => false,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setComposingEffect)) {
        return effect.value
      }
    }
    return value
  }
})

export const editorCallbacksFacet = Facet.define<EditorCallbacks, EditorCallbacks>({
  combine(values) {
    return (
      values[values.length - 1] ?? {
        onOpenWikiLink: () => undefined,
        onOpenExternalUrl: () => undefined,
        onTagClick: () => undefined
      }
    )
  }
})
