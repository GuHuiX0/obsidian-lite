import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { type EditorState, type Range, StateField } from '@codemirror/state'
import { Decoration, type DecorationSet, EditorView, WidgetType } from '@codemirror/view'
import katex from 'katex'
import {
  type FrontmatterResult,
  parseFrontmatter,
  parseWikiLinkRaw,
  resolveAttachmentTarget,
  resolveWikiTarget,
  stripCodeAndFrontmatter
} from '@shared/markdownParser'
import type { UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'
import {
  type EditorCallbacks,
  editorCallbacksFacet,
  setVaultContextEffect,
  type VaultEditorContext,
  vaultContextField
} from './editorState'

const IMAGE_EXT_RE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i
const frontmatterCollapsedByNote = new Map<string, boolean>()

function selectionIntersects(state: EditorState, from: number, to: number): boolean {
  for (const range of state.selection.ranges) {
    if (range.from <= to && range.to >= from) return true
  }
  return false
}

function formatYamlValue(val: unknown): string {
  if (val === null || val === undefined) return '—'
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val)
  }
  if (val instanceof Date) return val.toISOString().slice(0, 10)
  try {
    return JSON.stringify(val)
  } catch {
    return String(val)
  }
}

class FrontmatterWidget extends WidgetType {
  constructor(
    private readonly fm: FrontmatterResult,
    private readonly noteRelPath: string,
    private readonly language: UILanguage,
    private readonly callbacks: EditorCallbacks
  ) {
    super()
  }

  eq(other: FrontmatterWidget): boolean {
    return (
      this.fm.raw === other.fm.raw &&
      this.fm.error === other.fm.error &&
      this.noteRelPath === other.noteRelPath &&
      this.language === other.language
    )
  }

  toDOM(view: EditorView): HTMLElement {
    const t = getMessages(this.language).editor
    const card = document.createElement('div')
    card.className = 'cm-md-frontmatter-card'

    const isCollapsed = frontmatterCollapsedByNote.get(this.noteRelPath) ?? false
    if (isCollapsed) card.classList.add('is-collapsed')

    const header = document.createElement('div')
    header.className = 'cm-md-fm-header'

    const toggleBtn = document.createElement('button')
    toggleBtn.type = 'button'
    toggleBtn.className = 'cm-md-fm-toggle'
    const entries = Object.entries(this.fm.data)
    toggleBtn.textContent = `${isCollapsed ? '▸' : '▾'} ${t.properties(entries.length)}`
    toggleBtn.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const next = !(frontmatterCollapsedByNote.get(this.noteRelPath) ?? false)
      frontmatterCollapsedByNote.set(this.noteRelPath, next)
      card.classList.toggle('is-collapsed', next)
      toggleBtn.textContent = `${next ? '▸' : '▾'} ${t.properties(entries.length)}`
    })

    const editBtn = document.createElement('button')
    editBtn.type = 'button'
    editBtn.className = 'cm-md-fm-edit'
    editBtn.textContent = t.editYaml
    editBtn.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const line2 = view.state.doc.lines >= 2 ? view.state.doc.line(2).from : 0
      view.dispatch({
        selection: { anchor: line2 },
        scrollIntoView: true
      })
      view.focus()
    })

    header.appendChild(toggleBtn)
    header.appendChild(editBtn)
    card.appendChild(header)

    if (this.fm.error) {
      const errEl = document.createElement('div')
      errEl.className = 'cm-md-fm-error'
      errEl.textContent = t.yamlError(this.fm.error)
      card.appendChild(errEl)
    }

    const body = document.createElement('div')
    body.className = 'cm-md-fm-body'

    if (entries.length === 0 && !this.fm.error) {
      const empty = document.createElement('div')
      empty.className = 'cm-md-fm-empty'
      empty.textContent = t.noProperties
      body.appendChild(empty)
    } else {
      for (const [key, val] of entries) {
        const row = document.createElement('div')
        row.className = 'cm-md-fm-row'

        const keyEl = document.createElement('div')
        keyEl.className = 'cm-md-fm-key'
        keyEl.textContent = key

        const valEl = document.createElement('div')
        valEl.className = 'cm-md-fm-val'

        if (key === 'tags' || key === 'tag') {
          for (const tag of this.fm.tags) {
            const chip = document.createElement('button')
            chip.type = 'button'
            chip.className = 'cm-md-fm-tag-chip'
            chip.textContent = `#${tag}`
            chip.addEventListener('mousedown', (e) => {
              e.preventDefault()
              e.stopPropagation()
              this.callbacks.onTagClick(tag)
            })
            valEl.appendChild(chip)
          }
          if (this.fm.tags.length === 0) {
            valEl.textContent = '—'
          }
        } else if (Array.isArray(val)) {
          if (val.length === 0) {
            valEl.textContent = '[]'
          } else {
            for (const item of val) {
              const chip = document.createElement('span')
              chip.className = 'cm-md-fm-chip'
              chip.textContent = formatYamlValue(item)
              valEl.appendChild(chip)
            }
          }
        } else {
          valEl.textContent = formatYamlValue(val)
        }

        row.appendChild(keyEl)
        row.appendChild(valEl)
        body.appendChild(row)
      }
    }

    card.appendChild(body)
    return card
  }

  ignoreEvent(): boolean {
    return true
  }
}

export function splitTableRow(line: string): string[] {
  const cells: string[] = []
  let current = ''
  let inBackticks = false
  let wikiDepth = 0

  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (ch === '\\' && i + 1 < line.length && line[i + 1] === '|') {
      current += '|'
      i++
      continue
    }
    if (ch === '`') {
      inBackticks = !inBackticks
      current += ch
      continue
    }
    if (!inBackticks) {
      if (ch === '[' && line[i + 1] === '[') {
        wikiDepth++
        current += '[['
        i++
        continue
      }
      if (ch === ']' && line[i + 1] === ']' && wikiDepth > 0) {
        wikiDepth--
        current += ']]'
        i++
        continue
      }
      if (ch === '|' && wikiDepth === 0) {
        cells.push(current.trim())
        current = ''
        continue
      }
    }
    current += ch
  }
  cells.push(current.trim())

  if (cells.length > 0 && cells[0] === '') cells.shift()
  if (cells.length > 0 && cells[cells.length - 1] === '') cells.pop()
  return cells
}

type CellAlign = 'left' | 'center' | 'right'

function parseAlignments(delimiterCells: string[]): CellAlign[] {
  return delimiterCells.map((cell) => {
    const t = cell.trim()
    const left = t.startsWith(':')
    const right = t.endsWith(':')
    if (left && right) return 'center'
    if (right) return 'right'
    return 'left'
  })
}

function renderCellInlineText(
  parent: HTMLElement,
  text: string,
  ctx: VaultEditorContext,
  callbacks: EditorCallbacks
): void {
  // Tokenize inline code, inline math, wiki links, markdown links, bold, italic, strike, highlight
  const tokenRe =
    /(`[^`\n]+`|\$(?!\s)[^$\n]+?(?<!\s)\$|\[\[[^\]\n]+?\]\]|\[[^\]\n]+?\]\([^)\n]+?\)|\*\*[^*\n]+?\*\*|~~[^~\n]+?~~|==[^=\n]+?==|\*[^*\n]+?\*)/g

  let last = 0
  for (const match of text.matchAll(tokenRe)) {
    const idx = match.index ?? 0
    if (idx > last) {
      parent.appendChild(document.createTextNode(text.slice(last, idx)))
    }
    const token = match[0]

    if (token.startsWith('`') && token.endsWith('`')) {
      const code = document.createElement('code')
      code.className = 'cm-md-inline-code'
      code.textContent = token.slice(1, -1)
      parent.appendChild(code)
    } else if (token.startsWith('$') && token.endsWith('$')) {
      const span = document.createElement('span')
      span.className = 'cm-md-math-inline'
      span.innerHTML = katex.renderToString(token.slice(1, -1), {
        displayMode: false,
        throwOnError: false
      })
      parent.appendChild(span)
    } else if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2)
      const parsed = parseWikiLinkRaw(inner)
      const resolved = resolveWikiTarget(parsed.target, ctx.noteRelPath, ctx.index.notes)
      const btn = document.createElement('span')
      btn.className = `cm-md-wikilink${resolved ? '' : ' is-unresolved'}`
      btn.textContent = parsed.alias || parsed.target || parsed.heading || inner
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault()
        e.stopPropagation()
        callbacks.onOpenWikiLink(parsed.target, parsed.heading)
      })
      parent.appendChild(btn)
    } else if (token.startsWith('[')) {
      const m = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
      if (m) {
        const a = document.createElement('span')
        a.className = 'cm-md-link'
        a.textContent = m[1]
        const href = m[2]
        a.addEventListener('mousedown', (e) => {
          e.preventDefault()
          e.stopPropagation()
          callbacks.onOpenExternalUrl(href)
        })
        parent.appendChild(a)
      } else {
        parent.appendChild(document.createTextNode(token))
      }
    } else if (token.startsWith('**') && token.endsWith('**')) {
      const strong = document.createElement('strong')
      strong.textContent = token.slice(2, -2)
      parent.appendChild(strong)
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      const del = document.createElement('del')
      del.textContent = token.slice(2, -2)
      parent.appendChild(del)
    } else if (token.startsWith('==') && token.endsWith('==')) {
      const mark = document.createElement('mark')
      mark.className = 'cm-md-highlight'
      mark.textContent = token.slice(2, -2)
      parent.appendChild(mark)
    } else if (token.startsWith('*') && token.endsWith('*')) {
      const em = document.createElement('em')
      em.textContent = token.slice(1, -1)
      parent.appendChild(em)
    }

    last = idx + token.length
  }

  if (last < text.length) {
    parent.appendChild(document.createTextNode(text.slice(last)))
  }
}

class TableWidget extends WidgetType {
  constructor(
    private readonly rawMarkdown: string,
    private readonly startLine: number,
    private readonly ctx: VaultEditorContext,
    private readonly callbacks: EditorCallbacks
  ) {
    super()
  }

  eq(other: TableWidget): boolean {
    return (
      this.rawMarkdown === other.rawMarkdown &&
      this.startLine === other.startLine &&
      this.ctx.noteRelPath === other.ctx.noteRelPath &&
      this.ctx.index.notes === other.ctx.index.notes
    )
  }

  toDOM(view: EditorView): HTMLElement {
    const wrap = document.createElement('div')
    wrap.className = 'cm-md-table-wrap'

    const lines = this.rawMarkdown.split(/\r?\n/)
    const headerCells = splitTableRow(lines[0] ?? '')
    const alignments = parseAlignments(splitTableRow(lines[1] ?? ''))
    const bodyRows = lines.slice(2).map((l) => splitTableRow(l))

    const table = document.createElement('table')
    table.className = 'cm-md-table'

    const focusLine = (offset: number): void => {
      const targetLineNum = Math.min(view.state.doc.lines, this.startLine + offset)
      const lineInfo = view.state.doc.line(targetLineNum)
      view.dispatch({
        selection: { anchor: lineInfo.from },
        scrollIntoView: true
      })
      view.focus()
    }

    const thead = document.createElement('thead')
    const headTr = document.createElement('tr')
    const colCount = Math.max(headerCells.length, alignments.length)
    for (let c = 0; c < colCount; c++) {
      const th = document.createElement('th')
      th.style.textAlign = alignments[c] ?? 'left'
      renderCellInlineText(th, headerCells[c] ?? '', this.ctx, this.callbacks)
      th.addEventListener('mousedown', (e) => {
        e.preventDefault()
        focusLine(0)
      })
      headTr.appendChild(th)
    }
    thead.appendChild(headTr)
    table.appendChild(thead)

    if (bodyRows.length > 0) {
      const tbody = document.createElement('tbody')
      bodyRows.forEach((cells, rIdx) => {
        const tr = document.createElement('tr')
        for (let c = 0; c < colCount; c++) {
          const td = document.createElement('td')
          td.style.textAlign = alignments[c] ?? 'left'
          renderCellInlineText(td, cells[c] ?? '', this.ctx, this.callbacks)
          td.addEventListener('mousedown', (e) => {
            e.preventDefault()
            focusLine(rIdx + 2)
          })
          tr.appendChild(td)
        }
        tbody.appendChild(tr)
      })
      table.appendChild(tbody)
    }

    wrap.appendChild(table)
    return wrap
  }

  ignoreEvent(): boolean {
    return true
  }
}

class DisplayMathWidget extends WidgetType {
  constructor(
    private readonly latex: string,
    private readonly from: number,
    private readonly language: UILanguage
  ) {
    super()
  }

  eq(other: DisplayMathWidget): boolean {
    return (
      this.latex === other.latex &&
      this.from === other.from &&
      this.language === other.language
    )
  }

  toDOM(view: EditorView): HTMLElement {
    const t = getMessages(this.language).editor
    const el = document.createElement('div')
    el.className = 'cm-md-math-block'
    el.title = t.clickEditLatex
    el.innerHTML = katex.renderToString(this.latex, {
      displayMode: true,
      throwOnError: false
    })
    el.addEventListener('mousedown', (e) => {
      e.preventDefault()
      e.stopPropagation()
      const anchor = Math.min(view.state.doc.length, this.from + 2)
      view.dispatch({
        selection: { anchor },
        scrollIntoView: true
      })
      view.focus()
    })
    return el
  }

  ignoreEvent(): boolean {
    return true
  }
}

class ImageEmbedWidget extends WidgetType {
  constructor(
    private readonly rawTarget: string,
    private readonly alt: string,
    private readonly width: number | undefined,
    private readonly noteRelPath: string,
    private readonly resolvedAttachment: string | null,
    private readonly lineFrom: number,
    private readonly language: UILanguage
  ) {
    super()
  }

  eq(other: ImageEmbedWidget): boolean {
    return (
      this.rawTarget === other.rawTarget &&
      this.alt === other.alt &&
      this.width === other.width &&
      this.noteRelPath === other.noteRelPath &&
      this.resolvedAttachment === other.resolvedAttachment &&
      this.lineFrom === other.lineFrom &&
      this.language === other.language
    )
  }

  toDOM(view: EditorView): HTMLElement {
    const t = getMessages(this.language).editor
    const figure = document.createElement('figure')
    figure.className = 'cm-md-image-embed'

    const focusSource = (e: MouseEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      view.dispatch({
        selection: { anchor: this.lineFrom },
        scrollIntoView: true
      })
      view.focus()
    }

    const isHttp = /^https?:\/\//i.test(this.rawTarget)
    const isUnsafe = /^(javascript|data|vbscript|file):/i.test(this.rawTarget)

    if (isUnsafe) {
      const fallback = document.createElement('div')
      fallback.className = 'cm-md-image-missing'
      fallback.textContent = t.unsupportedImg(this.rawTarget)
      fallback.addEventListener('mousedown', focusSource)
      figure.appendChild(fallback)
      return figure
    }

    const targetForUrl = this.resolvedAttachment ?? this.rawTarget
    const src = isHttp
      ? this.rawTarget
      : `vault-asset://vault/${encodeURIComponent(targetForUrl)}?from=${encodeURIComponent(this.noteRelPath)}`

    const img = document.createElement('img')
    img.src = src
    img.alt = this.alt || this.rawTarget
    img.draggable = false
    if (this.width && this.width > 0) {
      img.style.width = `${this.width}px`
    }

    const fallback = document.createElement('div')
    fallback.className = 'cm-md-image-missing'
    fallback.style.display = 'none'
    fallback.textContent = t.missingImg(this.rawTarget)

    img.addEventListener('error', () => {
      img.style.display = 'none'
      fallback.style.display = 'block'
    })

    img.addEventListener('mousedown', focusSource)
    fallback.addEventListener('mousedown', focusSource)

    figure.appendChild(img)
    figure.appendChild(fallback)

    if (this.alt && this.alt !== this.rawTarget) {
      const cap = document.createElement('figcaption')
      cap.className = 'cm-md-image-caption'
      cap.textContent = this.alt
      cap.addEventListener('mousedown', focusSource)
      figure.appendChild(cap)
    }

    return figure
  }

  ignoreEvent(): boolean {
    return true
  }
}

function parseImageLine(
  lineText: string
): { target: string; alt: string; width?: number } | null {
  const wikiMatch = lineText.match(/^[ \t]*!\[\[([^\]|\r\n]+?)(?:\|([^\]]+?))?\]\][ \t]*$/)
  if (wikiMatch) {
    const target = wikiMatch[1].trim()
    if (!IMAGE_EXT_RE.test(target.split('#')[0].split('?')[0])) {
      return null
    }
    const extra = wikiMatch[2]?.trim()
    let alt = ''
    let width: number | undefined
    if (extra) {
      const parts = extra.split('|').map((s) => s.trim())
      for (const p of parts) {
        if (/^\d+$/.test(p)) {
          width = Number(p)
        } else if (p) {
          alt = p
        }
      }
    }
    return { target, alt, width }
  }

  const mdMatch = lineText.match(/^[ \t]*!\[([^\]\r\n]*?)\]\(([^)\r\n]+?)\)[ \t]*$/)
  if (mdMatch) {
    const rawAlt = mdMatch[1].trim()
    const target = mdMatch[2].trim().replace(/^<|>$/g, '')
    let alt = rawAlt
    let width: number | undefined
    const altWidthMatch = rawAlt.match(/^(.*?)\|(\d+)$/)
    if (altWidthMatch) {
      alt = altWidthMatch[1].trim()
      width = Number(altWidthMatch[2])
    } else if (/^\d+$/.test(rawAlt)) {
      alt = ''
      width = Number(rawAlt)
    }
    return { target, alt, width }
  }

  return null
}

function overlapsAny(from: number, to: number, ranges: { from: number; to: number }[]): boolean {
  return ranges.some((r) => from <= r.to && to >= r.from)
}

function buildBlockDecorations(state: EditorState): DecorationSet {
  const docText = state.doc.toString()
  if (!docText) return Decoration.none

  const ctx = state.field(vaultContextField)
  const callbacks = state.facet(editorCallbacksFacet)
  const decorations: Range<Decoration>[] = []
  const occupied: { from: number; to: number }[] = []

  // 1. YAML Frontmatter
  const fm = parseFrontmatter(docText.slice(0, Math.min(docText.length, 32768)))
  if (fm) {
    occupied.push({ from: fm.from, to: fm.to })
    if (!selectionIntersects(state, fm.from, fm.to)) {
      decorations.push(
        Decoration.replace({
          widget: new FrontmatterWidget(fm, ctx.noteRelPath, ctx.language, callbacks),
          block: true
        }).range(fm.from, fm.to)
      )
    }
  }

  // 2. GFM Markdown Tables
  const tree = ensureSyntaxTree(state, state.doc.length, 50) ?? syntaxTree(state)
  tree.iterate({
    enter(node) {
      if (node.name !== 'Table') return
      if (overlapsAny(node.from, node.to, occupied)) return false
      occupied.push({ from: node.from, to: node.to })
      if (!selectionIntersects(state, node.from, node.to)) {
        const startLine = state.doc.lineAt(node.from).number
        const rawTable = state.doc.sliceString(node.from, node.to)
        decorations.push(
          Decoration.replace({
            widget: new TableWidget(rawTable, startLine, ctx, callbacks),
            block: true
          }).range(node.from, node.to)
        )
      }
      return false
    }
  })

  // 3. Display Math $$...$$ (using masked text so fenced/inline code and frontmatter are skipped)
  const masked = stripCodeAndFrontmatter(docText)
  let openMathLine: { from: number; contentStart: number } | null = null

  for (let ln = 1; ln <= state.doc.lines; ln++) {
    const line = state.doc.line(ln)
    if (overlapsAny(line.from, line.to, occupied)) {
      openMathLine = null
      continue
    }
    const maskedLine = masked.slice(line.from, line.to)

    if (!openMathLine) {
      // Single-line $$ ... $$
      const single = maskedLine.match(/^[ \t]*\$\$(.+?)\$\$[ \t]*$/)
      if (single && single[1].trim().length > 0) {
        const rawLine = state.doc.sliceString(line.from, line.to)
        const openIdx = rawLine.indexOf('$$')
        const closeIdx = rawLine.lastIndexOf('$$')
        const latex = rawLine.slice(openIdx + 2, closeIdx).trim()
        occupied.push({ from: line.from, to: line.to })
        if (!selectionIntersects(state, line.from, line.to)) {
          decorations.push(
            Decoration.replace({
              widget: new DisplayMathWidget(latex, line.from, ctx.language),
              block: true
            }).range(line.from, line.to)
          )
        }
        continue
      }

      // Opening $$ fence
      if (/^[ \t]*\$\$[ \t]*$/.test(maskedLine)) {
        openMathLine = { from: line.from, contentStart: line.to + 1 }
      }
    } else if (/^[ \t]*\$\$[ \t]*$/.test(maskedLine)) {
      const from = openMathLine.from
      const to = line.to
      const latex = state.doc
        .sliceString(openMathLine.contentStart, Math.max(openMathLine.contentStart, line.from))
        .trim()
      openMathLine = null
      occupied.push({ from, to })
      if (!selectionIntersects(state, from, to)) {
        decorations.push(
          Decoration.replace({
            widget: new DisplayMathWidget(latex, from, ctx.language),
            block: true
          }).range(from, to)
        )
      }
    }
  }

  // 4. Standalone Local Image Embeds
  for (let ln = 1; ln <= state.doc.lines; ln++) {
    const line = state.doc.line(ln)
    if (overlapsAny(line.from, line.to, occupied)) continue
    const maskedLine = masked.slice(line.from, line.to)
    if (maskedLine.trim().length === 0) continue

    const parsed = parseImageLine(state.doc.sliceString(line.from, line.to))
    if (!parsed) continue

    occupied.push({ from: line.from, to: line.to })
    if (!selectionIntersects(state, line.from, line.to)) {
      const resolvedAtt = resolveAttachmentTarget(
        parsed.target,
        ctx.noteRelPath,
        ctx.index.attachments
      )
      decorations.push(
        Decoration.replace({
          widget: new ImageEmbedWidget(
            parsed.target,
            parsed.alt,
            parsed.width,
            ctx.noteRelPath,
            resolvedAtt,
            line.from,
            ctx.language
          ),
          block: true
        }).range(line.from, line.to)
      )
    }
  }

  return Decoration.set(decorations, true)
}

export function createBlockLivePreviewField(enabled: boolean): StateField<DecorationSet> {
  return StateField.define<DecorationSet>({
    create(state) {
      return enabled ? buildBlockDecorations(state) : Decoration.none
    },
    update(value, tr) {
      if (!enabled) return Decoration.none
      const hasContextChange = tr.effects.some((e) => e.is(setVaultContextEffect))
      // Always rebuild on doc change, selection change, or vault context update
      if (
        tr.docChanged ||
        tr.selection !== tr.startState.selection ||
        syntaxTree(tr.state) !== syntaxTree(tr.startState) ||
        tr.state.field(vaultContextField) !== tr.startState.field(vaultContextField) ||
        hasContextChange
      ) {
        return buildBlockDecorations(tr.state)
      }
      return value
    },
    provide(field) {
      return EditorView.decorations.from(field)
    }
  })
}
