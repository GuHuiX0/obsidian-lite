import { type Language, StreamLanguage, type StringStream } from '@codemirror/language'

interface LangSpec {
  keywords: Set<string>
  atoms: Set<string>
  types: Set<string>
  hashComment?: boolean
  slashComment?: boolean
  blockComment?: boolean
  dashComment?: boolean
  backtickString?: boolean
  xmlLike?: boolean
  caseInsensitive?: boolean
}

interface StreamState {
  inBlockComment: boolean
  stringQuote: '"' | "'" | '`' | null
}

function makeStreamLanguage(spec: LangSpec): Language {
  return StreamLanguage.define<StreamState>({
    startState: () => ({ inBlockComment: false, stringQuote: null }),
    token(stream: StringStream, state: StreamState): string | null {
      if (state.inBlockComment) {
        if (stream.skipTo('*/')) {
          stream.match('*/')
          state.inBlockComment = false
        } else {
          stream.skipToEnd()
        }
        return 'comment'
      }

      if (state.stringQuote) {
        const q = state.stringQuote
        while (!stream.eol()) {
          const ch = stream.next()
          if (ch === '\\') {
            stream.next()
          } else if (ch === q) {
            state.stringQuote = null
            break
          }
        }
        return 'string'
      }

      if (stream.eatSpace()) return null

      if (spec.slashComment && stream.match('//')) {
        stream.skipToEnd()
        return 'comment'
      }
      if (spec.blockComment && stream.match('/*')) {
        state.inBlockComment = true
        if (stream.skipTo('*/')) {
          stream.match('*/')
          state.inBlockComment = false
        } else {
          stream.skipToEnd()
        }
        return 'comment'
      }
      if (spec.hashComment && stream.match('#')) {
        stream.skipToEnd()
        return 'comment'
      }
      if (spec.dashComment && stream.match('--')) {
        stream.skipToEnd()
        return 'comment'
      }

      const ch = stream.peek()
      if (ch === '"' || ch === "'" || (spec.backtickString && ch === '`')) {
        stream.next()
        state.stringQuote = ch
        while (!stream.eol()) {
          const c = stream.next()
          if (c === '\\') {
            stream.next()
          } else if (c === ch) {
            state.stringQuote = null
            break
          }
        }
        return 'string'
      }

      if (spec.xmlLike && stream.match(/^<\/?[A-Za-z_][\w:-]*/)) {
        return 'tagName'
      }
      if (spec.xmlLike && (stream.match('/>') || ch === '>')) {
        if (ch === '>') stream.next()
        return 'operator'
      }

      if (stream.match(/^0[xXbBoO][0-9a-fA-F_]+/) || stream.match(/^\d[\d_]*(?:\.\d[\d_]*)?(?:[eE][+-]?\d+)?/)) {
        return 'number'
      }

      if (stream.match(/^[A-Za-z_$][\w$-]*/)) {
        const word = stream.current()
        const lookup = spec.caseInsensitive ? word.toLowerCase() : word
        if (spec.keywords.has(lookup)) return 'keyword'
        if (spec.atoms.has(lookup)) return 'atom'
        if (spec.types.has(lookup)) return 'typeName'
        if (stream.peek() === ':') return 'propertyName'
        return 'variableName'
      }

      if (stream.match(/^[+\-*/%=!<>&|^~?:]+/)) {
        return 'operator'
      }

      stream.next()
      return null
    }
  })
}

const JS_TS_LANG = makeStreamLanguage({
  slashComment: true,
  blockComment: true,
  backtickString: true,
  keywords: new Set([
    'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'debugger', 'default', 'delete', 'do', 'else', 'enum', 'export', 'extends',
    'finally', 'for', 'from', 'function', 'if', 'implements', 'import', 'in',
    'instanceof', 'interface', 'let', 'new', 'of', 'private', 'protected', 'public',
    'readonly', 'return', 'static', 'switch', 'throw', 'try', 'type', 'typeof',
    'var', 'void', 'while', 'with', 'yield'
  ]),
  atoms: new Set(['true', 'false', 'null', 'undefined', 'NaN', 'Infinity', 'this', 'super']),
  types: new Set([
    'string', 'number', 'boolean', 'unknown', 'never', 'any', 'object', 'Promise',
    'Record', 'Array', 'Map', 'Set', 'Date', 'Error'
  ])
})

const PYTHON_LANG = makeStreamLanguage({
  hashComment: true,
  keywords: new Set([
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def',
    'del', 'elif', 'else', 'except', 'finally', 'for', 'from', 'global', 'if',
    'import', 'in', 'is', 'lambda', 'match', 'case', 'nonlocal', 'not', 'or',
    'pass', 'raise', 'return', 'try', 'while', 'with', 'yield'
  ]),
  atoms: new Set(['True', 'False', 'None', 'self', 'cls']),
  types: new Set(['int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'object'])
})

const JSON_LANG = makeStreamLanguage({
  keywords: new Set([]),
  atoms: new Set(['true', 'false', 'null']),
  types: new Set([])
})

const SHELL_LANG = makeStreamLanguage({
  hashComment: true,
  backtickString: true,
  keywords: new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'until',
    'case', 'esac', 'function', 'return', 'local', 'export', 'source', 'exit',
    'param', 'foreach', 'switch', 'try', 'catch', 'finally', 'throw'
  ]),
  atoms: new Set(['true', 'false', '$true', '$false', '$null']),
  types: new Set(['string', 'int', 'bool', 'array', 'hashtable'])
})

const SQL_LANG = makeStreamLanguage({
  dashComment: true,
  blockComment: true,
  caseInsensitive: true,
  keywords: new Set([
    'select', 'from', 'where', 'and', 'or', 'not', 'in', 'is', 'join', 'inner',
    'left', 'right', 'full', 'on', 'group', 'by', 'having', 'order', 'asc', 'desc',
    'limit', 'offset', 'insert', 'into', 'values', 'update', 'set', 'delete',
    'create', 'table', 'index', 'drop', 'alter', 'add', 'as', 'distinct', 'union',
    'case', 'when', 'then', 'else', 'end', 'primary', 'key'
  ]),
  atoms: new Set(['null', 'true', 'false']),
  types: new Set(['int', 'integer', 'bigint', 'text', 'varchar', 'boolean', 'date', 'timestamp', 'json', 'jsonb'])
})

const CSS_LANG = makeStreamLanguage({
  blockComment: true,
  slashComment: true,
  keywords: new Set(['@import', '@media', '@keyframes', '@supports', '@layer', 'important', 'from', 'to']),
  atoms: new Set(['auto', 'none', 'inherit', 'initial', 'unset', 'block', 'inline', 'flex', 'grid', 'solid', 'transparent']),
  types: new Set([])
})

const YAML_LANG = makeStreamLanguage({
  hashComment: true,
  keywords: new Set([]),
  atoms: new Set(['true', 'false', 'null', '~', 'yes', 'no']),
  types: new Set([])
})

const SYSTEMS_LANG = makeStreamLanguage({
  slashComment: true,
  blockComment: true,
  backtickString: true,
  keywords: new Set([
    'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'enum',
    'fn', 'for', 'func', 'go', 'if', 'impl', 'import', 'in', 'interface', 'let',
    'loop', 'map', 'match', 'mod', 'mut', 'package', 'pub', 'range', 'return',
    'select', 'struct', 'switch', 'trait', 'type', 'use', 'var', 'where', 'while',
    'class', 'public', 'private', 'protected', 'static', 'final', 'void', 'new'
  ]),
  atoms: new Set(['true', 'false', 'nil', 'null', 'None', 'Some', 'Ok', 'Err', 'self', 'this']),
  types: new Set([
    'int', 'int64', 'uint', 'float64', 'string', 'bool', 'byte', 'rune', 'error',
    'i32', 'i64', 'u32', 'u64', 'usize', 'f64', 'str', 'String', 'Vec', 'Option', 'Result'
  ])
})

const XML_LANG = makeStreamLanguage({
  xmlLike: true,
  keywords: new Set([]),
  atoms: new Set(['true', 'false']),
  types: new Set([])
})

const LANGUAGE_MAP: Record<string, Language> = {
  js: JS_TS_LANG,
  javascript: JS_TS_LANG,
  jsx: JS_TS_LANG,
  ts: JS_TS_LANG,
  typescript: JS_TS_LANG,
  tsx: JS_TS_LANG,
  py: PYTHON_LANG,
  python: PYTHON_LANG,
  json: JSON_LANG,
  jsonc: JSON_LANG,
  bash: SHELL_LANG,
  sh: SHELL_LANG,
  shell: SHELL_LANG,
  zsh: SHELL_LANG,
  powershell: SHELL_LANG,
  ps1: SHELL_LANG,
  sql: SQL_LANG,
  css: CSS_LANG,
  scss: CSS_LANG,
  yaml: YAML_LANG,
  yml: YAML_LANG,
  go: SYSTEMS_LANG,
  golang: SYSTEMS_LANG,
  rust: SYSTEMS_LANG,
  rs: SYSTEMS_LANG,
  c: SYSTEMS_LANG,
  cpp: SYSTEMS_LANG,
  java: SYSTEMS_LANG,
  html: XML_LANG,
  xml: XML_LANG,
  svg: XML_LANG
}

export function resolveCodeLanguage(info: string): Language | null {
  const token = info.trim().split(/\s+/)[0]?.toLowerCase()
  if (!token) return null
  return LANGUAGE_MAP[token] ?? null
}
