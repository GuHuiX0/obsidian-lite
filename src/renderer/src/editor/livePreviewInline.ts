import { syntaxTree } from '@codemirror/language'
import type { EditorState, Range } from '@codemirror/state'
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType
} from '@codemirror/view'
import katex from 'katex'
import {
  parseFrontmatter,
  parseWikiLinkRaw,
  resolveWikiTarget
} from '@shared/markdownParser'
import type { UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'
import {
  composingStateField,
  type EditorCallbacks,
  editorCallbacksFacet,
  vaultContextField
} from './editorState'

function selectionIntersects(state: EditorState, from: number, to: number): boolean {
  for (const range of state.selection.ranges) {
    if (range.from <= to && range.to >= from) return true
  }
  return false
}

function selectionOnLine(state: EditorState, lineFrom: number, lineTo: number): boolean {
  return selectionIntersects(state, lineFrom, lineTo)
}

class CheckboxWidget extends WidgetType {
  constructor(
    private readonly from: number,
    private readonly to: number,
    private readonly checked: boolean
  ) {
    super()
  }

  eq(other: CheckboxWidget): boolean {
    return this.from === other.from && this.to === other.to && this.checked === other.checked
  }

  toDOM(view: EditorView): HTMLElement {
    const input = document.createElement('input')
    input.type = 'checkbox'
    input.className = 'cm-md-checkbox'
    input.checked = this.checked
    input.setAttribute('aria-label', 'Toggle task checkbox')
    input.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const next = this.checked ? '[ ]' : '[x]'
      view.dispatch({
        changes: { from: this.from, to: this.to, insert: next }
      })
    })
    return input
  }

  ignoreEvent(): boolean {
    return true
  }
}

class HorizontalRuleWidget extends WidgetType {
  eq(): boolean {
    return true
  }

  toDOM(): HTMLElement {
    const hr = document.createElement('div')
    hr.className = 'cm-md-hr'
    return hr
  }

  ignoreEvent(): boolean {
    return false
  }
}

class CodeCopyWidget extends WidgetType {
  constructor(
    private readonly codeText: string,
    private readonly lang: string,
    private readonly language: UILanguage
  ) {
    super()
  }

  eq(other: CodeCopyWidget): boolean {
    return (
      this.codeText === other.codeText &&
      this.lang === other.lang &&
      this.language === other.language
    )
  }

  toDOM(): HTMLElement {
    const t = getMessages(this.language).editor
    const box = document.createElement('span')
    box.className = 'cm-md-code-toolbar'

    if (this.lang) {
      const langBadge = document.createElement('span')
      langBadge.className = 'cm-md-code-lang'
      langBadge.textContent = this.lang
      box.appendChild(langBadge)
    }

    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'cm-md-code-copy'
    btn.textContent = t.copy
    btn.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      void navigator.clipboard.writeText(this.codeText).then(() => {
        btn.textContent = t.copied
        btn.classList.add('is-copied')
        setTimeout(() => {
          btn.textContent = t.copy
          btn.classList.remove('is-copied')
        }, 1500)
      })
    })
    box.appendChild(btn)
    return box
  }

  ignoreEvent(): boolean {
    return true
  }
}

class WikiLinkWidget extends WidgetType {
  constructor(
    private readonly display: string,
    private readonly target: string,
    private readonly heading: string | undefined,
    private readonly resolved: boolean,
    private readonly language: UILanguage,
    private readonly callbacks: EditorCallbacks
  ) {
    super()
  }

  eq(other: WikiLinkWidget): boolean {
    return (
      this.display === other.display &&
      this.target === other.target &&
      this.heading === other.heading &&
      this.resolved === other.resolved &&
      this.language === other.language
    )
  }

  toDOM(): HTMLElement {
    const t = getMessages(this.language).editor
    const span = document.createElement('span')
    span.className = `cm-md-wikilink${this.resolved ? '' : ' is-unresolved'}`
    span.textContent = this.display
    const fullTarget = `${this.target}${this.heading ? '#' + this.heading : ''}`
    span.title = this.resolved ? t.openWiki(fullTarget) : t.createWiki(this.target)
    span.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return
      e.preventDefault()
      e.stopPropagation()
      this.callbacks.onOpenWikiLink(this.target, this.heading)
    })
    return span
  }

  ignoreEvent(): boolean {
    return true
  }
}

class InlineMathWidget extends WidgetType {
  constructor(
    private readonly latex: string,
    private readonly from: number
  ) {
    super()
  }

  eq(other: InlineMathWidget): boolean {
    return this.latex === other.latex && this.from === other.from
  }

  toDOM(view: EditorView): HTMLElement {
    const span = document.createElement('span')
    span.className = 'cm-md-math-inline'
    span.innerHTML = katex.renderToString(this.latex, {
      displayMode: false,
      throwOnError: false
    })
    span.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const anchor = Math.min(view.state.doc.length, this.from + 1)
      view.dispatch({
        selection: { anchor },
        scrollIntoView: true
      })
      view.focus()
    })
    return span
  }

  ignoreEvent(): boolean {
    return true
  }
}

interface TextSpan {
  from: number
  to: number
}

function insideAny(from: number, to: number, spans: TextSpan[]): boolean {
  return spans.some((s) => from >= s.from && to <= s.to)
}

function overlapsAny(from: number, to: number, spans: TextSpan[]): boolean {
  return spans.some((s) => from < s.to && to > s.from)
}

function findInlineMathMatches(
  lineText: string,
  lineFrom: number,
  excludedSpans: TextSpan[]
): { from: number; to: number; latex: string }[] {
  const results: { from: number; to: number; latex: string }[] = []
  let i = 0

  while (i < lineText.length) {
    if (lineText[i] !== '$') {
      i++
      continue
    }
    if (i > 0 && lineText[i - 1] === '\\') {
      i++
      continue
    }
    if (lineText[i + 1] === '$') {
      i += 2
      continue
    }
    const nextChar = lineText[i + 1]
    if (!nextChar || /\s/.test(nextChar)) {
      i++
      continue
    }

    const startDoc = lineFrom + i
    if (insideAny(startDoc, startDoc + 1, excludedSpans)) {
      i++
      continue
    }

    let j = i + 1
    let closeIdx = -1
    while (j < lineText.length) {
      if (lineText[j] === '$' && lineText[j - 1] !== '\\') {
        if (lineText[j + 1] === '$') {
          j += 2
          continue
        }
        if (!/\s/.test(lineText[j - 1]) && !/\d/.test(lineText[j + 1] ?? '')) {
          closeIdx = j
          break
        }
      }
      j++
    }

    if (closeIdx !== -1) {
      const endDoc = lineFrom + closeIdx + 1
      if (!overlapsAny(startDoc, endDoc, excludedSpans)) {
        results.push({
          from: startDoc,
          to: endDoc,
          latex: lineText.slice(i + 1, closeIdx)
        })
        i = closeIdx + 1
        continue
      }
    }
    i++
  }

  return results
}

function buildInlineDecorations(view: EditorView): DecorationSet {
  const state = view.state
  const doc = state.doc
  const decorations: Range<Decoration>[] = []
  const ctx = state.field(vaultContextField)
  const callbacks = state.facet(editorCallbacksFacet)

  const composing = view.composing || state.field(composingStateField, false)
  const composingLines = new Set<number>()
  if (composing) {
    for (const range of state.selection.ranges) {
      const startLn = doc.lineAt(range.from).number
      const endLn = doc.lineAt(range.to).number
      for (let ln = startLn; ln <= endLn; ln++) {
        composingLines.add(ln)
      }
    }
  }

  const fm = parseFrontmatter(doc.sliceString(0, Math.min(doc.length, 32768)))
  const fmTo = fm ? fm.to : -1
  if (fm && selectionIntersects(state, 0, fm.to)) {
    for (let ln = 1; ln <= fm.endLine && ln <= doc.lines; ln++) {
      const line = doc.line(ln)
      decorations.push(Decoration.line({ class: 'cm-md-frontmatter-line' }).range(line.from))
    }
  }

  const tree = syntaxTree(state)
  const skippedBlockSpans: TextSpan[] = []
  const codeAndLinkSpans: TextSpan[] = []
  const decoratedHeadingLines = new Set<number>()

  for (const { from: visFrom, to: visTo } of view.visibleRanges) {
    tree.iterate({
      from: visFrom,
      to: visTo,
      enter(node) {
        if (node.name === 'Document') return true
        if (fm && node.to <= fmTo) {
          return false
        }
        if (fm && node.from < fmTo) {
          return true
        }

        if (node.name === 'Table') {
          if (!selectionIntersects(state, node.from, node.to)) {
            skippedBlockSpans.push({ from: node.from, to: node.to })
            return false
          }
          return true
        }

        if (node.name === 'FencedCode' || node.name === 'CodeBlock') {
          skippedBlockSpans.push({ from: node.from, to: node.to })
          const startLine = doc.lineAt(node.from)
          const endLine = doc.lineAt(node.to)
          let lang = ''
          const infoNode = node.node.getChild('CodeInfo')
          if (infoNode) {
            lang = doc.sliceString(infoNode.from, infoNode.to).trim()
          }
          const bodyFrom = Math.min(node.to, startLine.to + 1)
          let bodyTo = endLine.from > bodyFrom ? endLine.from - 1 : bodyFrom
          const lastLineText = doc.sliceString(endLine.from, endLine.to).trim()
          if (!/^(`{3,}|~{3,})$/.test(lastLineText)) {
            bodyTo = node.to
          }
          const codeBody = doc.sliceString(bodyFrom, Math.max(bodyFrom, bodyTo))

          for (let ln = startLine.number; ln <= endLine.number; ln++) {
            const line = doc.line(ln)
            let cls = 'cm-md-codeblock-line'
            if (ln === startLine.number) cls += ' cm-md-codeblock-start'
            if (ln === endLine.number) cls += ' cm-md-codeblock-end'
            decorations.push(Decoration.line({ class: cls }).range(line.from))
          }

          decorations.push(
            Decoration.widget({
              widget: new CodeCopyWidget(codeBody, lang, ctx.language),
              side: 1
            }).range(startLine.to)
          )
          return false
        }

        if (node.name.startsWith('ATXHeading')) {
          const level = Number(node.name.slice('ATXHeading'.length)) || 1
          const line = doc.lineAt(node.from)
          if (!decoratedHeadingLines.has(line.number)) {
            decoratedHeadingLines.add(line.number)
            decorations.push(Decoration.line({ class: `cm-md-h${level}` }).range(line.from))
          }
          const canHide =
            !selectionOnLine(state, line.from, line.to) && !composingLines.has(line.number)
          if (canHide) {
            const mark = node.node.getChild('HeaderMark')
            if (mark && doc.lineAt(mark.from).number === doc.lineAt(mark.to).number) {
              const after = doc.sliceString(mark.to, mark.to + 1) === ' ' ? mark.to + 1 : mark.to
              decorations.push(Decoration.replace({}).range(mark.from, after))
            }
          }
          return true
        }

        if (node.name === 'Blockquote') {
          const startLn = doc.lineAt(node.from).number
          const endLn = doc.lineAt(node.to).number
          for (let ln = startLn; ln <= endLn; ln++) {
            const line = doc.line(ln)
            decorations.push(Decoration.line({ class: 'cm-md-blockquote-line' }).range(line.from))
          }
          return true
        }

        if (node.name === 'QuoteMark') {
          const line = doc.lineAt(node.from)
          if (!selectionOnLine(state, line.from, line.to) && !composingLines.has(line.number)) {
            const after = doc.sliceString(node.to, node.to + 1) === ' ' ? node.to + 1 : node.to
            if (doc.lineAt(node.from).number === doc.lineAt(after).number) {
              decorations.push(Decoration.replace({}).range(node.from, after))
            }
          }
          return true
        }

        if (node.name === 'HorizontalRule') {
          const line = doc.lineAt(node.from)
          if (
            !selectionOnLine(state, line.from, line.to) &&
            !composingLines.has(line.number) &&
            line.from === node.from &&
            line.to === node.to
          ) {
            decorations.push(
              Decoration.replace({ widget: new HorizontalRuleWidget() }).range(node.from, node.to)
            )
          }
          return false
        }

        if (node.name === 'StrongEmphasis') {
          decorations.push(Decoration.mark({ class: 'cm-md-strong' }).range(node.from, node.to))
          if (
            !selectionIntersects(state, node.from, node.to) &&
            !composingLines.has(doc.lineAt(node.from).number)
          ) {
            for (const mark of node.node.getChildren('EmphasisMark')) {
              if (doc.lineAt(mark.from).number === doc.lineAt(mark.to).number) {
                decorations.push(Decoration.replace({}).range(mark.from, mark.to))
              }
            }
          }
          return true
        }

        if (node.name === 'Emphasis') {
          decorations.push(Decoration.mark({ class: 'cm-md-em' }).range(node.from, node.to))
          if (
            !selectionIntersects(state, node.from, node.to) &&
            !composingLines.has(doc.lineAt(node.from).number)
          ) {
            for (const mark of node.node.getChildren('EmphasisMark')) {
              if (doc.lineAt(mark.from).number === doc.lineAt(mark.to).number) {
                decorations.push(Decoration.replace({}).range(mark.from, mark.to))
              }
            }
          }
          return true
        }

        if (node.name === 'Strikethrough') {
          decorations.push(Decoration.mark({ class: 'cm-md-strike' }).range(node.from, node.to))
          if (
            !selectionIntersects(state, node.from, node.to) &&
            !composingLines.has(doc.lineAt(node.from).number)
          ) {
            for (const mark of node.node.getChildren('StrikethroughMark')) {
              if (doc.lineAt(mark.from).number === doc.lineAt(mark.to).number) {
                decorations.push(Decoration.replace({}).range(mark.from, mark.to))
              }
            }
          }
          return true
        }

        if (node.name === 'InlineCode') {
          codeAndLinkSpans.push({ from: node.from, to: node.to })
          decorations.push(Decoration.mark({ class: 'cm-md-inline-code' }).range(node.from, node.to))
          if (
            !selectionIntersects(state, node.from, node.to) &&
            !composingLines.has(doc.lineAt(node.from).number)
          ) {
            for (const mark of node.node.getChildren('CodeMark')) {
              if (doc.lineAt(mark.from).number === doc.lineAt(mark.to).number) {
                decorations.push(Decoration.replace({}).range(mark.from, mark.to))
              }
            }
          }
          return false
        }

        if (node.name === 'TaskMarker') {
          const line = doc.lineAt(node.from)
          const raw = doc.sliceString(node.from, node.to)
          const checked = /^\[[xX]\]$/.test(raw)
          if (checked) {
            decorations.push(Decoration.line({ class: 'cm-md-task-done' }).range(line.from))
          }
          if (
            !selectionIntersects(state, node.from, node.to) &&
            !composingLines.has(line.number) &&
            doc.lineAt(node.from).number === doc.lineAt(node.to).number
          ) {
            decorations.push(
              Decoration.replace({
                widget: new CheckboxWidget(node.from, node.to, checked)
              }).range(node.from, node.to)
            )
          }
          return false
        }

        if (node.name === 'ListMark') {
          const text = doc.sliceString(node.from, node.to)
          if (text === '-' || text === '*' || text === '+') {
            decorations.push(Decoration.mark({ class: 'cm-md-list-bullet' }).range(node.from, node.to))
          } else {
            decorations.push(Decoration.mark({ class: 'cm-md-list-num' }).range(node.from, node.to))
          }
          return false
        }

        if (node.name === 'Link') {
          const isWrappedWiki =
            (node.from >= 1 &&
              doc.sliceString(node.from - 1, node.from) === '[' &&
              doc.sliceString(node.to, node.to + 1) === ']') ||
            doc.sliceString(node.from, node.from + 2) === '[['
          if (isWrappedWiki) {
            return false
          }

          const urlNode = node.node.getChild('URL')
          if (!urlNode) {
            return true
          }

          codeAndLinkSpans.push({ from: node.from, to: node.to })
          const urlText = doc.sliceString(urlNode.from, urlNode.to)
          const marks = node.node.getChildren('LinkMark')
          const lineNum = doc.lineAt(node.from).number
          const sameLine = lineNum === doc.lineAt(node.to).number

          if (
            sameLine &&
            marks.length >= 4 &&
            !selectionIntersects(state, node.from, node.to) &&
            !composingLines.has(lineNum)
          ) {
            const openBracket = marks[0]
            const closeBracket = marks[1]
            const labelFrom = openBracket.to
            const labelTo = closeBracket.from
            decorations.push(Decoration.replace({}).range(openBracket.from, openBracket.to))
            if (labelTo > labelFrom) {
              decorations.push(
                Decoration.mark({
                  class: 'cm-md-link',
                  attributes: { 'data-href': urlText }
                }).range(labelFrom, labelTo)
              )
            }
            decorations.push(Decoration.replace({}).range(closeBracket.from, node.to))
          } else {
            decorations.push(
              Decoration.mark({
                class: 'cm-md-link-source',
                attributes: { 'data-href': urlText }
              }).range(node.from, node.to)
            )
          }
          return true
        }

        return true
      }
    })
  }

  // Line pass on visible ranges for wiki links, ==highlight==, $inline math$, and #tags
  const processedLines = new Set<number>()
  let inDisplayMath = false

  // Quickly determine if visible start is inside a multi-line $$ block
  if (view.visibleRanges.length > 0) {
    const firstVisLine = doc.lineAt(view.visibleRanges[0].from).number
    for (let ln = 1; ln < firstVisLine; ln++) {
      const txt = doc.line(ln).text
      if (ln <= (fm?.endLine ?? 0)) continue
      if (/^[ \t]*\$\$[ \t]*$/.test(txt)) {
        inDisplayMath = !inDisplayMath
      }
    }
  }

  for (const { from: visFrom, to: visTo } of view.visibleRanges) {
    const startLine = doc.lineAt(visFrom).number
    const endLine = doc.lineAt(visTo).number

    for (let ln = startLine; ln <= endLine; ln++) {
      if (processedLines.has(ln)) continue
      processedLines.add(ln)

      const line = doc.line(ln)
      if (fm && line.from <= fmTo) continue
      if (overlapsAny(line.from, line.to, skippedBlockSpans)) continue

      const lineText = line.text
      if (/^[ \t]*\$\$[ \t]*$/.test(lineText)) {
        inDisplayMath = !inDisplayMath
        continue
      }
      if (inDisplayMath) continue
      if (/^[ \t]*\$\$(.+?)\$\$[ \t]*$/.test(lineText)) continue

      const lineExclusions: TextSpan[] = codeAndLinkSpans.filter(
        (s) => s.from < line.to && s.to > line.from
      )
      const isComposingLine = composingLines.has(ln)

      // 1. Wiki Links [[...]] (excluding embeds ![[...]])
      const wikiRe = /(?<!!)\[\[([^\]\r\n]+?)\]\]/g
      for (const m of lineText.matchAll(wikiRe)) {
        const idx = m.index ?? 0
        const from = line.from + idx
        const to = from + m[0].length
        if (overlapsAny(from, to, lineExclusions)) continue
        lineExclusions.push({ from, to })

        const parsed = parseWikiLinkRaw(m[1])
        const resolved = resolveWikiTarget(parsed.target, ctx.noteRelPath, ctx.index.notes)
        const display = parsed.alias || parsed.target || (parsed.heading ? `#${parsed.heading}` : m[1])

        if (!selectionIntersects(state, from, to) && !isComposingLine) {
          decorations.push(
            Decoration.replace({
              widget: new WikiLinkWidget(
                display,
                parsed.target,
                parsed.heading,
                resolved !== null,
                ctx.language,
                callbacks
              )
            }).range(from, to)
          )
        } else {
          decorations.push(
            Decoration.mark({
              class: `cm-md-wikilink-source${resolved ? '' : ' is-unresolved'}`,
              attributes: {
                'data-wiki-target': parsed.target,
                'data-wiki-heading': parsed.heading ?? ''
              }
            }).range(from, to)
          )
        }
      }

      // 2. Highlight ==text==
      const hlRe = /==([^\r\n=](?:[^\r\n]*?[^\r\n=])?)==/g
      for (const m of lineText.matchAll(hlRe)) {
        const idx = m.index ?? 0
        const from = line.from + idx
        const to = from + m[0].length
        if (overlapsAny(from, to, lineExclusions)) continue
        decorations.push(Decoration.mark({ class: 'cm-md-highlight' }).range(from + 2, to - 2))
        if (!selectionIntersects(state, from, to) && !isComposingLine) {
          decorations.push(Decoration.replace({}).range(from, from + 2))
          decorations.push(Decoration.replace({}).range(to - 2, to))
        }
      }

      // 3. Inline Math $...$
      const mathMatches = findInlineMathMatches(lineText, line.from, lineExclusions)
      for (const mm of mathMatches) {
        lineExclusions.push({ from: mm.from, to: mm.to })
        if (!selectionIntersects(state, mm.from, mm.to) && !isComposingLine) {
          decorations.push(
            Decoration.replace({
              widget: new InlineMathWidget(mm.latex, mm.from)
            }).range(mm.from, mm.to)
          )
        } else {
          decorations.push(Decoration.mark({ class: 'cm-md-math-source' }).range(mm.from, mm.to))
        }
      }

      // 4. URLs in line (prevent #fragment in https://a.b#c from matching as tag)
      for (const urlMatch of lineText.matchAll(/https?:\/\/[^\s)>\]"'`]+/gi)) {
        const uFrom = line.from + (urlMatch.index ?? 0)
        lineExclusions.push({ from: uFrom, to: uFrom + urlMatch[0].length })
      }

      // 5. Inline #tags
      const tagRe = /(^|[\s(\[{【「『,，;；:：!！?？])#([\p{L}\p{N}_/-]+)/gu
      for (const tm of lineText.matchAll(tagRe)) {
        const prefixLen = tm[1].length
        const rawTag = tm[2].replace(/^\/+|\/+$/g, '')
        if (!rawTag || rawTag.includes('//') || !/[\p{L}_-]/u.test(rawTag)) continue
        const from = line.from + (tm.index ?? 0) + prefixLen
        const to = from + 1 + rawTag.length
        if (overlapsAny(from, to, lineExclusions)) continue
        decorations.push(
          Decoration.mark({
            class: 'cm-md-tag',
            attributes: { 'data-tag': rawTag }
          }).range(from, to)
        )
      }
    }
  }

  return Decoration.set(decorations, true)
}

export const inlineLivePreviewPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet

    constructor(view: EditorView) {
      this.decorations = buildInlineDecorations(view)
    }

    update(update: ViewUpdate): void {
      if (
        update.docChanged ||
        update.selectionSet ||
        update.viewportChanged ||
        syntaxTree(update.state) !== syntaxTree(update.startState) ||
        update.state.field(vaultContextField) !== update.startState.field(vaultContextField) ||
        update.state.field(composingStateField) !== update.startState.field(composingStateField)
      ) {
        this.decorations = buildInlineDecorations(update.view)
      }
    }
  },
  {
    decorations: (v) => v.decorations,
    eventHandlers: {
      mousedown(event, view) {
        const target = event.target as HTMLElement | null
        if (!target) return false
        const callbacks = view.state.facet(editorCallbacksFacet)

        const tagEl = target.closest<HTMLElement>('.cm-md-tag')
        if (tagEl?.dataset.tag && event.button === 0) {
          event.preventDefault()
          event.stopPropagation()
          callbacks.onTagClick(tagEl.dataset.tag)
          return true
        }

        const linkEl = target.closest<HTMLElement>('.cm-md-link')
        if (linkEl?.dataset.href && event.button === 0) {
          event.preventDefault()
          event.stopPropagation()
          callbacks.onOpenExternalUrl(linkEl.dataset.href)
          return true
        }

        const sourceLinkEl = target.closest<HTMLElement>('.cm-md-link-source')
        if (sourceLinkEl?.dataset.href && (event.ctrlKey || event.metaKey) && event.button === 0) {
          event.preventDefault()
          event.stopPropagation()
          callbacks.onOpenExternalUrl(sourceLinkEl.dataset.href)
          return true
        }

        const wikiSrcEl = target.closest<HTMLElement>('.cm-md-wikilink-source')
        if (wikiSrcEl && (event.ctrlKey || event.metaKey) && event.button === 0) {
          event.preventDefault()
          event.stopPropagation()
          callbacks.onOpenWikiLink(
            wikiSrcEl.dataset.wikiTarget ?? '',
            wikiSrcEl.dataset.wikiHeading || undefined
          )
          return true
        }

        return false
      }
    }
  }
)
