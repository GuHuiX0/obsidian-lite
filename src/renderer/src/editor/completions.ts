import type { Completion, CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import { syntaxTree } from '@codemirror/language'
import { resolveWikiTarget } from '@shared/markdownParser'
import { getMessages } from '@renderer/i18n'
import { vaultContextField } from './editorState'

function isInCodeContext(context: CompletionContext): boolean {
  const tree = syntaxTree(context.state)
  let node: ReturnType<typeof tree.resolveInner> | null = tree.resolveInner(context.pos, -1)
  while (node) {
    if (
      node.name === 'FencedCode' ||
      node.name === 'CodeBlock' ||
      node.name === 'InlineCode'
    ) {
      return true
    }
    node = node.parent
  }
  return false
}

export function wikiLinkCompletionSource(context: CompletionContext): CompletionResult | null {
  if (isInCodeContext(context)) return null

  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(0, context.pos - line.from)

  // Match unclosed `[[...` (excluding `![[...`)
  const openIdx = before.lastIndexOf('[[')
  if (openIdx === -1) return null
  if (openIdx > 0 && before[openIdx - 1] === '!') return null
  const inside = before.slice(openIdx + 2)
  if (inside.includes(']]')) return null

  const ctx = context.state.field(vaultContextField)
  const notes = Object.values(ctx.index.notes)

  // Heading completion inside `[[Note#...`
  const hashIdx = inside.indexOf('#')
  if (hashIdx !== -1) {
    const rawTarget = inside.slice(0, hashIdx).trim()
    const resolvedRel = rawTarget
      ? resolveWikiTarget(rawTarget, ctx.noteRelPath, ctx.index.notes)
      : ctx.noteRelPath
    const noteMeta = resolvedRel ? ctx.index.notes[resolvedRel] : undefined
    if (!noteMeta) return null

    const from = line.from + openIdx + 2 + hashIdx + 1
    const options: Completion[] = noteMeta.headings.map((h) => ({
      label: h.text,
      detail: `H${h.level}`,
      type: 'keyword',
      apply: `${h.text}]]`
    }))

    return {
      from,
      options,
      validFor: /^[^\]|\r\n]*$/
    }
  }

  const from = line.from + openIdx + 2
  const options: Completion[] = []

  for (const note of notes) {
    const pathHint = note.folder ? note.folder : 'Vault root'
    options.push({
      label: note.stem,
      detail: pathHint,
      type: 'text',
      boost: note.relPath === ctx.noteRelPath ? -1 : 1,
      apply: (view, _completion, applyFrom, applyTo) => {
        // Use folder-qualified target only if another note shares the same stem
        const duplicateStem = notes.filter(
          (n) => n.stem.toLowerCase() === note.stem.toLowerCase()
        ).length > 1
        const insertName = duplicateStem ? note.relPath.replace(/\.md$/i, '') : note.stem
        const alreadyClosed = view.state.doc.sliceString(applyTo, applyTo + 2) === ']]'
        view.dispatch({
          changes: {
            from: applyFrom,
            to: applyTo,
            insert: alreadyClosed ? insertName : `${insertName}]]`
          },
          selection: {
            anchor: applyFrom + insertName.length + (alreadyClosed ? 2 : 2)
          }
        })
      }
    })

    for (const alias of note.aliases) {
      const t = getMessages(ctx.language).editor
      options.push({
        label: alias,
        detail: t.completionAliasPrefix(note.stem),
        type: 'variable',
        apply: (view, _completion, applyFrom, applyTo) => {
          const insertText = `${note.stem}|${alias}`
          const alreadyClosed = view.state.doc.sliceString(applyTo, applyTo + 2) === ']]'
          view.dispatch({
            changes: {
              from: applyFrom,
              to: applyTo,
              insert: alreadyClosed ? insertText : `${insertText}]]`
            },
            selection: {
              anchor: applyFrom + insertText.length + 2
            }
          })
        }
      })
    }
  }

  return {
    from,
    options,
    validFor: /^[^\]|#\r\n]*$/
  }
}

export function tagCompletionSource(context: CompletionContext): CompletionResult | null {
  if (isInCodeContext(context)) return null

  const line = context.state.doc.lineAt(context.pos)
  const before = line.text.slice(0, context.pos - line.from)
  const match = before.match(/(?:^|[\s(\[{【「『,，;；])#([\p{L}\p{N}_/-]*)$/u)
  if (!match) return null

  const ctx = context.state.field(vaultContextField)
  const t = getMessages(ctx.language).editor
  const queryLen = match[1].length
  const from = context.pos - queryLen

  const options: Completion[] = ctx.index.allTags.map((item) => ({
    label: `#${item.tag}`,
    detail: t.completionNoteCount(item.count),
    type: 'keyword',
    apply: item.tag
  }))

  return {
    from,
    options,
    validFor: /^[\p{L}\p{N}_/-]*$/u
  }
}
