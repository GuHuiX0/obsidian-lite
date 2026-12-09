import type { HeadingMeta, NoteMeta, OutgoingLink, TagTreeNode, UILanguage } from './types'

export interface FileNameValidationResult {
  valid: boolean
  error?: string
}

export interface FrontmatterResult {
  raw: string
  data: Record<string, unknown>
  tags: string[]
  aliases: string[]
  from: number
  to: number
  endLine: number
  error?: string
}

const WINDOWS_FORBIDDEN_RE = /[<>:"/\\|?*\x00-\x1f]/
const WINDOWS_RESERVED_RE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i
const NATURAL_COLLATOR = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

export function validateFileName(
  name: string,
  lang: UILanguage = 'zh'
): FileNameValidationResult {
  const isEn = lang === 'en'
  if (!name || name.trim().length === 0) {
    return { valid: false, error: isEn ? 'Name cannot be empty' : '名称不能为空' }
  }
  if (name !== name.trim()) {
    return {
      valid: false,
      error: isEn ? 'Name cannot start or end with spaces' : '名称首尾不能包含空格'
    }
  }
  if (name.startsWith('.') || name.endsWith('.')) {
    return {
      valid: false,
      error: isEn ? 'Name cannot start or end with "."' : '名称首尾不能包含 "."'
    }
  }
  if (WINDOWS_FORBIDDEN_RE.test(name)) {
    return {
      valid: false,
      error: isEn
        ? 'Cannot contain forbidden characters < > : " / \\ | ? *'
        : '不能包含非法字符 < > : " / \\ | ? *'
    }
  }
  const baseSegment = name.split('.')[0] ?? ''
  if (WINDOWS_RESERVED_RE.test(baseSegment)) {
    return {
      valid: false,
      error: isEn
        ? `"${baseSegment}" is a reserved Windows device name`
        : `"${baseSegment}" 为 Windows 系统保留名称`
    }
  }
  return { valid: true }
}

export function stripMdExtension(relPath: string): string {
  return relPath.replace(/\.md$/i, '')
}

export function normalizeRelPath(relPath: string): string {
  return relPath.replace(/\\/g, '/').replace(/^\/+/, '').replace(/\/+$/, '')
}

export function joinPosixPath(...parts: string[]): string {
  const segments: string[] = []
  for (const part of parts) {
    if (!part) continue
    for (const seg of part.replace(/\\/g, '/').split('/')) {
      if (!seg || seg === '.') continue
      if (seg === '..') {
        segments.pop()
      } else {
        segments.push(seg)
      }
    }
  }
  return segments.join('/')
}

export function dirnamePosix(relPath: string): string {
  const norm = normalizeRelPath(relPath)
  const idx = norm.lastIndexOf('/')
  return idx === -1 ? '' : norm.slice(0, idx)
}

export function basenamePosix(relPath: string): string {
  const norm = normalizeRelPath(relPath)
  const idx = norm.lastIndexOf('/')
  return idx === -1 ? norm : norm.slice(idx + 1)
}

function normalizeTagToken(raw: string): string | null {
  let clean = raw.trim()
  if (clean.startsWith('#')) clean = clean.slice(1)
  clean = clean.replace(/^\/+|\/+$/g, '')
  if (!clean || clean.includes('//')) return null
  if (!/[\p{L}_-]/u.test(clean)) return null
  if (!/^[\p{L}\p{N}_/-]+$/u.test(clean)) return null
  return clean
}

function parseListField(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value
      .flatMap((v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : []))
      .map((s) => s.trim())
      .filter(Boolean)
  }
  if (typeof value === 'string') {
    return value
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}

function parseFrontmatterTags(value: unknown): string[] {
  let items: string[] = []
  if (Array.isArray(value)) {
    items = value
      .flatMap((v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : []))
      .flatMap((s) => s.split(/[\s,]+/))
  } else if (typeof value === 'string') {
    items = value.split(/[\s,]+/)
  }
  const seen = new Set<string>()
  const out: string[] = []
  for (const item of items) {
    const normalized = normalizeTagToken(item)
    if (!normalized) continue
    const key = normalized.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      out.push(normalized)
    }
  }
  return out
}

function stripYamlInlineComment(value: string): string {
  let quote: '"' | "'" | null = null
  for (let i = 0; i < value.length; i++) {
    const ch = value[i]
    if (quote) {
      if (quote === '"' && ch === '\\') {
        i++
        continue
      }
      if (quote === "'" && ch === "'" && value[i + 1] === "'") {
        i++
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
    } else if (ch === '#' && (i === 0 || /\s/.test(value[i - 1]))) {
      return value.slice(0, i).trim()
    }
  }
  return value.trim()
}

function splitFlowItems(inner: string): string[] {
  const items: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i]
    if (quote) {
      current += ch
      if (quote === '"' && ch === '\\' && i + 1 < inner.length) {
        current += inner[++i]
        continue
      }
      if (quote === "'" && ch === "'" && inner[i + 1] === "'") {
        current += inner[++i]
        continue
      }
      if (ch === quote) quote = null
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      current += ch
    } else if (ch === ',') {
      if (current.trim()) items.push(current.trim())
      current = ''
    } else {
      current += ch
    }
  }
  if (quote) {
    throw new Error('Unterminated quoted string in YAML flow collection')
  }
  if (current.trim()) items.push(current.trim())
  return items
}

function parseYamlScalar(rawToken: string): unknown {
  const token = rawToken.trim()
  if (token === '' || token === 'null' || token === '~') return null
  if (token === 'true') return true
  if (token === 'false') return false

  if (token.startsWith('"')) {
    if (!token.endsWith('"') || token.length < 2) {
      throw new Error('Unterminated double-quoted string in YAML')
    }
    return token
      .slice(1, -1)
      .replace(/\\(["\\ntr])/g, (_m, esc: string) =>
        esc === 'n' ? '\n' : esc === 't' ? '\t' : esc === 'r' ? '\r' : esc
      )
  }

  if (token.startsWith("'")) {
    if (!token.endsWith("'") || token.length < 2) {
      throw new Error('Unterminated single-quoted string in YAML')
    }
    return token.slice(1, -1).replace(/''/g, "'")
  }

  if (/^-?\d+(?:\.\d+)?$/.test(token)) {
    return Number(token)
  }

  return token
}

function parseYamlValue(rawVal: string): unknown {
  const clean = stripYamlInlineComment(rawVal)
  if (clean === '') return null

  if (clean.startsWith('[')) {
    if (!clean.endsWith(']')) {
      throw new Error('Unclosed YAML flow array')
    }
    const inner = clean.slice(1, -1).trim()
    if (!inner) return []
    return splitFlowItems(inner).map((item) => parseYamlScalar(item))
  }

  if (clean.startsWith('{')) {
    if (!clean.endsWith('}')) {
      throw new Error('Unclosed YAML flow mapping')
    }
    const inner = clean.slice(1, -1).trim()
    const obj: Record<string, unknown> = {}
    if (!inner) return obj
    for (const part of splitFlowItems(inner)) {
      const colonIdx = part.indexOf(':')
      if (colonIdx === -1) throw new Error('Invalid entry in YAML flow mapping')
      const k = String(parseYamlScalar(part.slice(0, colonIdx)))
      const v = parseYamlValue(part.slice(colonIdx + 1))
      obj[k] = v
    }
    return obj
  }

  return parseYamlScalar(clean)
}

export function parseSimpleYaml(raw: string): Record<string, unknown> {
  const data: Record<string, unknown> = {}
  const lines = raw.split(/\r?\n/)

  let currentKey: string | null = null
  let blockMode: 'list' | 'map' | null = null

  for (const line of lines) {
    if (!line.trim() || /^\s*#/.test(line)) continue

    const indent = line.match(/^[ \t]*/)?.[0].length ?? 0
    const trimmed = line.trim()

    if (indent > 0 && currentKey) {
      if (trimmed.startsWith('- ') || trimmed === '-') {
        if (blockMode === 'map') {
          throw new Error('Invalid YAML indentation: unexpected list item inside mapping')
        }
        if (!Array.isArray(data[currentKey])) {
          data[currentKey] = []
        }
        blockMode = 'list'
        const itemRaw = trimmed === '-' ? '' : trimmed.slice(2)
        ;(data[currentKey] as unknown[]).push(parseYamlValue(itemRaw))
        continue
      }

      const nestedColon = trimmed.indexOf(':')
      if (nestedColon !== -1) {
        if (blockMode === 'list') {
          throw new Error('Invalid YAML indentation: unexpected mapping inside list')
        }
        if (
          typeof data[currentKey] !== 'object' ||
          data[currentKey] === null ||
          Array.isArray(data[currentKey])
        ) {
          data[currentKey] = {}
        }
        blockMode = 'map'
        const subKey = trimmed.slice(0, nestedColon).trim()
        const subVal = trimmed.slice(nestedColon + 1)
        ;(data[currentKey] as Record<string, unknown>)[subKey] = parseYamlValue(subVal)
        continue
      }

      throw new Error(`Invalid indented YAML line: ${trimmed}`)
    }

    if (trimmed.startsWith('- ') || trimmed === '-') {
      throw new Error('Frontmatter must be a YAML mapping')
    }

    const colonIdx = trimmed.indexOf(':')
    if (colonIdx === -1) {
      throw new Error('Frontmatter must be a YAML mapping')
    }

    const key = String(parseYamlScalar(trimmed.slice(0, colonIdx).trim()))
    const rest = trimmed.slice(colonIdx + 1)
    const cleanRest = stripYamlInlineComment(rest)

    currentKey = key
    blockMode = null
    if (cleanRest === '') {
      data[key] = null
    } else {
      data[key] = parseYamlValue(rest)
    }
  }

  return data
}

export function parseFrontmatter(content: string): FrontmatterResult | null {
  const lineMatches = [...content.matchAll(/[^\r\n]*(\r?\n|$)/g)]
  // Remove trailing empty match at EOF
  const lines: { text: string; start: number; endWithoutNewline: number }[] = []
  for (const m of lineMatches) {
    if (m[0].length === 0 && m.index === content.length) break
    const rawLine = m[0]
    const nlLen = m[1]?.length ?? 0
    lines.push({
      text: rawLine.slice(0, rawLine.length - nlLen),
      start: m.index ?? 0,
      endWithoutNewline: (m.index ?? 0) + rawLine.length - nlLen
    })
    if ((m.index ?? 0) + rawLine.length >= content.length) break
  }

  if (lines.length < 2) return null
  if (!/^---[ \t]*$/.test(lines[0].text)) return null

  let closeIdx = -1
  for (let i = 1; i < lines.length; i++) {
    if (/^(---|\.\.\.)[ \t]*$/.test(lines[i].text)) {
      closeIdx = i
      break
    }
  }
  if (closeIdx === -1) return null

  const bodyStart = lines[1].start
  const bodyEnd = lines[closeIdx].start
  const raw = content.slice(bodyStart, bodyEnd).replace(/\r?\n$/, '')
  const to = lines[closeIdx].endWithoutNewline

  let data: Record<string, unknown> = {}
  let error: string | undefined
  if (raw.trim().length > 0) {
    try {
      data = parseSimpleYaml(raw)
    } catch (err) {
      error = err instanceof Error ? err.message : String(err)
    }
  }

  const rawTags = data.tags !== undefined ? data.tags : data.tag
  const rawAliases = data.aliases !== undefined ? data.aliases : data.alias

  return {
    raw,
    data,
    tags: parseFrontmatterTags(rawTags),
    aliases: parseListField(rawAliases),
    from: 0,
    to,
    endLine: closeIdx + 1,
    error
  }
}

/**
 * Replaces frontmatter, fenced code blocks, and inline code spans with spaces
 * while preserving `\r` and `\n` so character offsets and line numbers match `content`.
 */
export function stripCodeAndFrontmatter(content: string): string {
  const chars = content.split('')
  const maskRange = (from: number, to: number): void => {
    for (let i = from; i < to && i < chars.length; i++) {
      if (chars[i] !== '\n' && chars[i] !== '\r') {
        chars[i] = ' '
      }
    }
  }

  const fm = parseFrontmatter(content)
  if (fm) {
    maskRange(fm.from, fm.to)
  }

  // Scan fenced code blocks line by line starting after frontmatter
  const startOffset = fm ? fm.to : 0
  let pos = startOffset
  let activeFenceChar: '`' | '~' | null = null
  let activeFenceLen = 0
  let fenceStart = -1

  while (pos < content.length) {
    const nlIdx = content.indexOf('\n', pos)
    const lineEnd = nlIdx === -1 ? content.length : nlIdx + 1
    const rawLine = content.slice(pos, nlIdx === -1 ? content.length : nlIdx).replace(/\r$/, '')

    if (!activeFenceChar) {
      const openMatch = rawLine.match(/^[ \t]{0,3}(`{3,}|~{3,})(.*)$/)
      if (openMatch) {
        const fence = openMatch[1]
        const info = openMatch[2] ?? ''
        const fChar = fence[0] as '`' | '~'
        // CommonMark: backtick fence info string cannot contain backticks
        if (fChar === '~' || !info.includes('`')) {
          activeFenceChar = fChar
          activeFenceLen = fence.length
          fenceStart = pos
        }
      }
    } else {
      const closeRe = new RegExp(`^[ \\t]{0,3}${activeFenceChar}{${activeFenceLen},}[ \\t]*$`)
      if (closeRe.test(rawLine)) {
        maskRange(fenceStart, lineEnd)
        activeFenceChar = null
        activeFenceLen = 0
        fenceStart = -1
      }
    }
    pos = lineEnd
  }
  if (activeFenceChar && fenceStart !== -1) {
    maskRange(fenceStart, content.length)
  }

  // Mask inline code spans on remaining unmasked characters
  let i = 0
  while (i < chars.length) {
    if (chars[i] !== '`') {
      i++
      continue
    }
    let tickLen = 0
    while (i + tickLen < chars.length && chars[i + tickLen] === '`') {
      tickLen++
    }
    // Find matching closing run of exact length `tickLen` before a blank line
    let j = i + tickLen
    let foundClose = -1
    while (j < chars.length) {
      if (chars[j] === '\n') {
        // Check for blank line
        let k = j + 1
        while (k < chars.length && (chars[k] === ' ' || chars[k] === '\t' || chars[k] === '\r')) {
          k++
        }
        if (k < chars.length && chars[k] === '\n') {
          break
        }
      }
      if (chars[j] === '`') {
        let closeLen = 0
        while (j + closeLen < chars.length && chars[j + closeLen] === '`') {
          closeLen++
        }
        if (closeLen === tickLen) {
          foundClose = j + closeLen
          break
        }
        j += closeLen
        continue
      }
      j++
    }

    if (foundClose !== -1) {
      maskRange(i, foundClose)
      i = foundClose
    } else {
      i += tickLen
    }
  }

  return chars.join('')
}

export function extractHeadings(content: string): HeadingMeta[] {
  const masked = stripCodeAndFrontmatter(content)
  const lines = masked.split(/\r?\n/)
  const headings: HeadingMeta[] = []
  for (let i = 0; i < lines.length; i++) {
    const match = lines[i].match(/^[ \t]{0,3}(#{1,6})[ \t]+(.+?)[ \t]*$/)
    if (!match) continue
    const text = match[2].replace(/[ \t]+#+$/, '').trim()
    if (!text) continue
    headings.push({
      level: match[1].length,
      text,
      line: i + 1
    })
  }
  return headings
}

function maskNonTagConstructs(masked: string): string {
  // Mask wiki links [[...]], embeds ![[...]], markdown link URLs (...), and URLs http(s)://...
  let out = masked
  const replaceWithSpaces = (str: string, re: RegExp): string =>
    str.replace(re, (m) => m.replace(/[^\r\n]/g, ' '))

  out = replaceWithSpaces(out, /!?\[\[[^\]\r\n]*?\]\]/g)
  out = replaceWithSpaces(out, /\]\([^)\r\n]*?\)/g)
  out = replaceWithSpaces(out, /https?:\/\/[^\s)>\]"'`]+/gi)
  out = replaceWithSpaces(out, /&(?:#\d+|#x[0-9a-f]+|[a-z]+);/gi)
  return out
}

export function extractTags(content: string): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  const addTag = (raw: string): void => {
    const norm = normalizeTagToken(raw)
    if (!norm) return
    const key = norm.toLowerCase()
    if (!seen.has(key)) {
      seen.add(key)
      result.push(norm)
    }
  }

  const fm = parseFrontmatter(content)
  if (fm) {
    for (const tag of fm.tags) {
      addTag(tag)
    }
  }

  const safeBody = maskNonTagConstructs(stripCodeAndFrontmatter(content))
  const tagRe = /(^|[\s(\[{【「『,，;；:：!！?？])#([\p{L}\p{N}_/-]+)/gu
  for (const match of safeBody.matchAll(tagRe)) {
    addTag(match[2])
  }

  return result
}

function splitWikiLinkInner(inner: string): { target: string; heading?: string; alias?: string } {
  const pipeIdx = inner.indexOf('|')
  const hasEscapedPipe = pipeIdx > 0 && inner[pipeIdx - 1] === '\\'

  const targetPartRaw =
    pipeIdx === -1 ? inner : inner.slice(0, hasEscapedPipe ? pipeIdx - 1 : pipeIdx)
  const aliasRaw = pipeIdx === -1 ? undefined : inner.slice(pipeIdx + 1)

  const targetPart = targetPartRaw.trim()
  const alias = aliasRaw !== undefined ? aliasRaw.replace(/\\\|/g, '|').trim() : undefined

  const hashIdx = targetPart.indexOf('#')
  const target = (hashIdx === -1 ? targetPart : targetPart.slice(0, hashIdx)).trim()
  const heading = hashIdx === -1 ? undefined : targetPart.slice(hashIdx + 1).trim() || undefined

  return {
    target,
    heading,
    alias: alias || undefined
  }
}

export function parseWikiLinkRaw(inner: string): { target: string; heading?: string; alias?: string } {
  return splitWikiLinkInner(inner)
}

export function extractWikiLinks(content: string): OutgoingLink[] {
  const masked = stripCodeAndFrontmatter(content)
  const lines = content.split(/\r?\n/)
  const lineStarts: number[] = []
  let offset = 0
  for (const line of lines) {
    lineStarts.push(offset)
    offset += line.length + 1
    // Account for CRLF
    if (content[offset - 1] === '\n' && content[offset - 2] !== '\n') {
      // already handled by split(/\r?\n/)? Wait: if CRLF, \r was stripped in split, so adjust:
    }
  }
  // Accurate line index lookup using exact newline offsets
  const exactLineStarts: number[] = [0]
  for (let i = 0; i < content.length; i++) {
    if (content[i] === '\n') exactLineStarts.push(i + 1)
  }
  const offsetToLine = (idx: number): number => {
    let lo = 0
    let hi = exactLineStarts.length - 1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (exactLineStarts[mid] <= idx) lo = mid + 1
      else hi = mid - 1
    }
    return hi + 1
  }

  const links: OutgoingLink[] = []
  const re = /(?<!!)\[\[([^\]\r\n]+?)\]\]/g
  for (const match of masked.matchAll(re)) {
    const idx = match.index ?? 0
    const raw = content.slice(idx, idx + match[0].length)
    const inner = content.slice(idx + 2, idx + match[0].length - 2)
    const { target, heading, alias } = splitWikiLinkInner(inner)
    if (!target && !heading) continue
    const lineNum = offsetToLine(idx)
    const snippet = (lines[lineNum - 1] ?? '').trim()
    links.push({
      raw,
      target,
      heading,
      alias,
      line: lineNum,
      snippet
    })
  }
  return links
}

export function resolveWikiTarget(
  target: string,
  fromRelPath: string,
  notes: Record<string, NoteMeta>
): string | null {
  const clean = normalizeRelPath(target.replace(/^\.\//, ''))
  if (clean.length === 0) {
    return notes[fromRelPath] ? fromRelPath : null
  }
  const targetNoExt = stripMdExtension(clean).toLowerCase()
  const allNotes = Object.values(notes)
  if (allNotes.length === 0) return null

  // 1. Exact relative path from vault root
  for (const note of allNotes) {
    if (stripMdExtension(note.relPath).toLowerCase() === targetNoExt) {
      return note.relPath
    }
  }

  // 2. Relative path from current note's folder (supports `../` and relative subfolders)
  const fromFolder = dirnamePosix(fromRelPath)
  const relCandidate = stripMdExtension(joinPosixPath(fromFolder, clean)).toLowerCase()
  if (relCandidate) {
    for (const note of allNotes) {
      if (stripMdExtension(note.relPath).toLowerCase() === relCandidate) {
        return note.relPath
      }
    }
  }

  // 3. Same-folder stem match (when target has no slash)
  if (!targetNoExt.includes('/')) {
    for (const note of allNotes) {
      if (note.folder.toLowerCase() === fromFolder.toLowerCase() && note.stem.toLowerCase() === targetNoExt) {
        return note.relPath
      }
    }

    // 4. Shortest-path stem match across vault
    const stemMatches = allNotes
      .filter((n) => n.stem.toLowerCase() === targetNoExt)
      .sort((a, b) => a.relPath.length - b.relPath.length || NATURAL_COLLATOR.compare(a.relPath, b.relPath))
    if (stemMatches.length > 0) {
      return stemMatches[0].relPath
    }
  } else {
    // Path suffix match (`Sub/Note`)
    const suffixMatches = allNotes
      .filter((n) => stripMdExtension(n.relPath).toLowerCase().endsWith('/' + targetNoExt))
      .sort((a, b) => a.relPath.length - b.relPath.length || NATURAL_COLLATOR.compare(a.relPath, b.relPath))
    if (suffixMatches.length > 0) {
      return suffixMatches[0].relPath
    }
  }

  // 5. Alias match
  const aliasKey = clean.toLowerCase()
  const aliasMatches = allNotes
    .filter((n) => n.aliases.some((a) => a.toLowerCase() === aliasKey))
    .sort((a, b) => a.relPath.length - b.relPath.length || NATURAL_COLLATOR.compare(a.relPath, b.relPath))
  if (aliasMatches.length > 0) {
    return aliasMatches[0].relPath
  }

  return null
}

export function resolveAttachmentTarget(
  rawTarget: string,
  fromRelPath: string,
  attachments: string[]
): string | null {
  let clean = rawTarget.trim()
  if (!clean) return null
  if (/^(https?:|data:|blob:|vault-asset:)/i.test(clean)) return null
  try {
    clean = decodeURIComponent(clean)
  } catch {
    // Keep original if malformed URI encoding
  }
  clean = clean.split('#')[0].split('?')[0].trim()
  clean = normalizeRelPath(clean.replace(/^\.\//, ''))
  if (!clean) return null

  const lowerAttachments = attachments.map((a) => ({ orig: a, lower: a.toLowerCase() }))
  const targetLower = clean.toLowerCase()

  // 1. Exact path from vault root
  const exact = lowerAttachments.find((a) => a.lower === targetLower)
  if (exact) return exact.orig

  // 2. Relative from current note directory
  const fromDir = dirnamePosix(fromRelPath)
  const joined = joinPosixPath(fromDir, clean).toLowerCase()
  const relMatch = lowerAttachments.find((a) => a.lower === joined)
  if (relMatch) return relMatch.orig

  // 3. Same-folder filename match
  if (!targetLower.includes('/')) {
    const sameFolder = lowerAttachments.find(
      (a) => dirnamePosix(a.lower) === fromDir.toLowerCase() && basenamePosix(a.lower) === targetLower
    )
    if (sameFolder) return sameFolder.orig
  }

  // 4. Shortest-path filename or suffix match
  const suffixMatches = lowerAttachments
    .filter((a) =>
      targetLower.includes('/') ? a.lower.endsWith('/' + targetLower) : basenamePosix(a.lower) === targetLower
    )
    .sort((a, b) => a.orig.length - b.orig.length || NATURAL_COLLATOR.compare(a.orig, b.orig))

  return suffixMatches.length > 0 ? suffixMatches[0].orig : null
}

export function rewriteWikiLinksOnRename(
  content: string,
  oldRelPath: string,
  newRelPath: string
): { content: string; count: number } {
  const oldNorm = normalizeRelPath(oldRelPath)
  const newNorm = normalizeRelPath(newRelPath)
  const oldNoExt = stripMdExtension(oldNorm)
  const newNoExt = stripMdExtension(newNorm)
  const oldStem = basenamePosix(oldNoExt)
  const newStem = basenamePosix(newNoExt)
  const sameFolder = dirnamePosix(oldNorm).toLowerCase() === dirnamePosix(newNorm).toLowerCase()

  const masked = stripCodeAndFrontmatter(content)
  const re = /(?<!!)\[\[([^\]\r\n]+?)\]\]/g

  let out = ''
  let lastIdx = 0
  let count = 0

  for (const match of masked.matchAll(re)) {
    const idx = match.index ?? 0
    const fullLen = match[0].length
    const inner = content.slice(idx + 2, idx + fullLen - 2)

    // Preserve raw pipe delimiter (including `\|` used inside markdown tables)
    let pipeIdx = -1
    let escapedPipe = false
    for (let i = 0; i < inner.length; i++) {
      if (inner[i] === '|') {
        if (i > 0 && inner[i - 1] === '\\') {
          pipeIdx = i - 1
          escapedPipe = true
        } else {
          pipeIdx = i
        }
        break
      }
    }

    const rawBeforePipe = pipeIdx === -1 ? inner : inner.slice(0, pipeIdx)
    const rawPipeAndAlias = pipeIdx === -1 ? '' : (escapedPipe ? '\\|' : '|') + inner.slice(pipeIdx + (escapedPipe ? 2 : 1))

    const hashIdx = rawBeforePipe.indexOf('#')
    const rawTarget = (hashIdx === -1 ? rawBeforePipe : rawBeforePipe.slice(0, hashIdx)).trim()
    const rawHeading = hashIdx === -1 ? '' : rawBeforePipe.slice(hashIdx)

    if (!rawTarget) continue

    const hadMdExt = /\.md$/i.test(rawTarget)
    const targetNorm = stripMdExtension(normalizeRelPath(rawTarget.replace(/^\.\//, '')))
    const targetLower = targetNorm.toLowerCase()

    let replacementTarget: string | null = null
    if (targetLower === oldNoExt.toLowerCase()) {
      replacementTarget = hadMdExt ? `${newNoExt}.md` : newNoExt
    } else if (!targetNorm.includes('/') && targetLower === oldStem.toLowerCase()) {
      if (sameFolder) {
        replacementTarget = hadMdExt ? `${newStem}.md` : newStem
      } else {
        replacementTarget = hadMdExt ? `${newNoExt}.md` : newNoExt
      }
    } else if (targetNorm.includes('/') && oldNoExt.toLowerCase().endsWith('/' + targetLower)) {
      replacementTarget = hadMdExt ? `${newNoExt}.md` : newNoExt
    }

    if (replacementTarget !== null && replacementTarget !== rawTarget) {
      out += content.slice(lastIdx, idx)
      out += `[[${replacementTarget}${rawHeading}${rawPipeAndAlias}]]`
      lastIdx = idx + fullLen
      count++
    }
  }

  if (count === 0) {
    return { content, count: 0 }
  }

  out += content.slice(lastIdx)
  return { content: out, count }
}

export function buildTagTree(notes: Record<string, NoteMeta>): {
  tagTree: TagTreeNode[]
  allTags: { tag: string; count: number }[]
} {
  interface MutableNode {
    name: string
    fullTag: string
    notes: Set<string>
    children: Map<string, MutableNode>
  }

  const roots = new Map<string, MutableNode>()
  const flatMap = new Map<string, { display: string; notes: Set<string> }>()

  for (const note of Object.values(notes)) {
    for (const tag of note.tags) {
      const flatKey = tag.toLowerCase()
      let flatEntry = flatMap.get(flatKey)
      if (!flatEntry) {
        flatEntry = { display: tag, notes: new Set() }
        flatMap.set(flatKey, flatEntry)
      }
      flatEntry.notes.add(note.relPath)

      const parts = tag.split('/')
      let currentMap = roots
      let prefix = ''
      for (const part of parts) {
        prefix = prefix ? `${prefix}/${part}` : part
        const partKey = part.toLowerCase()
        let node = currentMap.get(partKey)
        if (!node) {
          node = {
            name: part,
            fullTag: prefix,
            notes: new Set(),
            children: new Map()
          }
          currentMap.set(partKey, node)
        }
        node.notes.add(note.relPath)
        currentMap = node.children
      }
    }
  }

  const freeze = (map: Map<string, MutableNode>): TagTreeNode[] =>
    [...map.values()]
      .sort((a, b) => NATURAL_COLLATOR.compare(a.name, b.name))
      .map((n) => ({
        name: n.name,
        fullTag: n.fullTag,
        count: n.notes.size,
        notes: [...n.notes].sort((a, b) => NATURAL_COLLATOR.compare(a, b)),
        children: freeze(n.children)
      }))

  const allTags = [...flatMap.values()]
    .map((entry) => ({ tag: entry.display, count: entry.notes.size }))
    .sort((a, b) => b.count - a.count || NATURAL_COLLATOR.compare(a.tag, b.tag))

  return {
    tagTree: freeze(roots),
    allTags
  }
}

export function parseNoteMeta(relPath: string, content: string, mtimeMs: number): NoteMeta {
  const norm = normalizeRelPath(relPath)
  const fm = parseFrontmatter(content)
  return {
    relPath: norm,
    stem: stripMdExtension(basenamePosix(norm)),
    folder: dirnamePosix(norm),
    headings: extractHeadings(content),
    aliases: fm?.aliases ?? [],
    tags: extractTags(content),
    outgoingLinks: extractWikiLinks(content),
    mtimeMs
  }
}
