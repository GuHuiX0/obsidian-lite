import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { tags as t } from '@lezer/highlight'
import type { ThemeMode } from '@shared/types'

const darkHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: '#c792ea' },
  { tag: [t.name, t.deleted, t.character, t.macroName], color: '#e06c75' },
  { tag: [t.propertyName], color: '#e5c07b' },
  { tag: [t.function(t.variableName), t.labelName], color: '#61afef' },
  { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: '#d19a66' },
  { tag: [t.definition(t.name), t.separator], color: '#dadada' },
  {
    tag: [t.typeName, t.className, t.number, t.changed, t.annotation, t.modifier, t.self, t.namespace],
    color: '#e5c07b'
  },
  { tag: [t.operator, t.operatorKeyword, t.url, t.escape, t.regexp, t.link], color: '#56b6c2' },
  { tag: [t.meta, t.comment], color: '#7f848e', fontStyle: 'italic' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.atom, t.bool, t.special(t.variableName)], color: '#d19a66' },
  { tag: [t.processingInstruction, t.string, t.inserted], color: '#98c379' },
  { tag: t.invalid, color: '#ff6b6b' }
])

const lightHighlightStyle = HighlightStyle.define([
  { tag: t.keyword, color: '#8b2be2' },
  { tag: [t.name, t.deleted, t.character, t.macroName], color: '#c9343e' },
  { tag: [t.propertyName], color: '#9b6500' },
  { tag: [t.function(t.variableName), t.labelName], color: '#1b66c9' },
  { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: '#b45309' },
  { tag: [t.definition(t.name), t.separator], color: '#24292f' },
  {
    tag: [t.typeName, t.className, t.number, t.changed, t.annotation, t.modifier, t.self, t.namespace],
    color: '#953800'
  },
  { tag: [t.operator, t.operatorKeyword, t.url, t.escape, t.regexp, t.link], color: '#0e7490' },
  { tag: [t.meta, t.comment], color: '#6e7781', fontStyle: 'italic' },
  { tag: t.strong, fontWeight: '700' },
  { tag: t.emphasis, fontStyle: 'italic' },
  { tag: t.strikethrough, textDecoration: 'line-through' },
  { tag: [t.atom, t.bool, t.special(t.variableName)], color: '#b45309' },
  { tag: [t.processingInstruction, t.string, t.inserted], color: '#1a7f37' },
  { tag: t.invalid, color: '#cf222e' }
])

export function createEditorTheme(mode: ThemeMode): Extension[] {
  const isDark = mode === 'dark'

  const baseTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: 'var(--bg-editor)',
        color: 'var(--text-primary)',
        height: '100%',
        fontSize: 'var(--editor-font-size)',
        fontFamily: 'var(--editor-font-family)'
      },
      '.cm-scroller': {
        overflow: 'auto',
        fontFamily: 'inherit',
        lineHeight: 'var(--editor-line-height)',
        backgroundColor: 'var(--bg-editor)'
      },
      '.cm-content': {
        maxWidth: 'var(--editor-max-width)',
        margin: '0 auto',
        padding: '32px 36px 96px 36px',
        caretColor: 'var(--accent)',
        fontFamily: 'inherit'
      },
      '.cm-line': {
        padding: '1px 0'
      },
      '&.cm-focused': {
        outline: 'none'
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: 'var(--accent)',
        borderLeftWidth: '2px'
      },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
        {
          backgroundColor: 'var(--selection-bg)'
        },
      '.cm-activeLine': {
        backgroundColor: 'transparent'
      },
      '.cm-gutters': {
        display: 'none'
      },
      '.cm-tooltip': {
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-strong)',
        borderRadius: '6px',
        color: 'var(--text-primary)',
        boxShadow: 'var(--shadow-popover)'
      },
      '.cm-tooltip-autocomplete ul li': {
        padding: '5px 10px',
        fontSize: '13px',
        lineHeight: '20px'
      },
      '.cm-tooltip-autocomplete ul li[aria-selected]': {
        backgroundColor: 'var(--accent-subtle)',
        color: 'var(--text-primary)'
      },
      '.cm-panels': {
        backgroundColor: 'var(--bg-sidebar)',
        color: 'var(--text-primary)',
        borderColor: 'var(--border-subtle)'
      },
      '.cm-searchMatch': {
        backgroundColor: isDark ? 'rgba(234, 179, 8, 0.24)' : 'rgba(234, 179, 8, 0.35)'
      },
      '.cm-searchMatch.cm-searchMatch-selected': {
        backgroundColor: isDark ? 'rgba(158, 140, 252, 0.35)' : 'rgba(108, 92, 231, 0.3)'
      }
    },
    { dark: isDark }
  )

  return [
    baseTheme,
    syntaxHighlighting(isDark ? darkHighlightStyle : lightHighlightStyle)
  ]
}
