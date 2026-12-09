import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildTagTree,
  extractHeadings,
  extractTags,
  extractWikiLinks,
  parseFrontmatter,
  parseNoteMeta,
  parseSimpleYaml,
  resolveAttachmentTarget,
  resolveWikiTarget,
  rewriteWikiLinksOnRename,
  stripCodeAndFrontmatter,
  validateFileName
} from '@shared/markdownParser'
import type { NoteMeta } from '@shared/types'
import { resolveCodeLanguage } from '@renderer/editor/codeHighlight'

describe('validateFileName', () => {
  it('accepts valid ASCII and CJK filenames', () => {
    assert.deepEqual(validateFileName('Architecture'), { valid: true })
    assert.deepEqual(validateFileName('工作笔记 2026-12'), { valid: true })
    assert.deepEqual(validateFileName('Math & Tables'), { valid: true })
  })

  it('rejects empty, whitespace-padded, dot-edged, forbidden chars, and reserved Windows names', () => {
    assert.equal(validateFileName('').valid, false)
    assert.equal(validateFileName('   ').valid, false)
    assert.equal(validateFileName(' leading').valid, false)
    assert.equal(validateFileName('trailing ').valid, false)
    assert.equal(validateFileName('.hidden').valid, false)
    assert.equal(validateFileName('note.').valid, false)
    assert.equal(validateFileName('a/b').valid, false)
    assert.equal(validateFileName('a\\b').valid, false)
    assert.equal(validateFileName('a:b').valid, false)
    assert.equal(validateFileName('a*b?').valid, false)
    assert.equal(validateFileName('CON').valid, false)
    assert.equal(validateFileName('nul.md').valid, false)
    assert.equal(validateFileName('Com1').valid, false)
    assert.equal(validateFileName('lpt9.txt').valid, false)

    const enEmpty = validateFileName('', 'en')
    assert.equal(enEmpty.valid, false)
    assert.match(enEmpty.error ?? '', /empty/i)
    const enReserved = validateFileName('CON.md', 'en')
    assert.equal(enReserved.valid, false)
    assert.match(enReserved.error ?? '', /reserved Windows/i)
  })
})

describe('parseSimpleYaml & parseFrontmatter', () => {
  it('parses valid YAML frontmatter with tags and aliases', () => {
    const md = [
      '---',
      'title: Demo Note',
      'tags:',
      '  - guide/quickstart',
      '  - "#workflow"',
      'aliases: [Alias A, 别名B]',
      '---',
      '',
      '# Heading'
    ].join('\n')

    const fm = parseFrontmatter(md)
    assert.ok(fm)
    assert.equal(fm.error, undefined)
    assert.equal(fm.data.title, 'Demo Note')
    assert.deepEqual(fm.tags, ['guide/quickstart', 'workflow'])
    assert.deepEqual(fm.aliases, ['Alias A', '别名B'])
    assert.equal(fm.endLine, 7)
  })

  it('parses scalars, comments, inline flow maps, and nested mappings', () => {
    const parsed = parseSimpleYaml([
      '# Header comment',
      'title: "Quoted: value" # trailing comment',
      'count: 42',
      'published: true',
      'emptyField:',
      'meta:',
      '  author: Alice',
      '  priority: 1'
    ].join('\n'))

    assert.equal(parsed.title, 'Quoted: value')
    assert.equal(parsed.count, 42)
    assert.equal(parsed.published, true)
    assert.equal(parsed.emptyField, null)
    assert.deepEqual(parsed.meta, { author: 'Alice', priority: 1 })
  })

  it('handles CRLF and empty frontmatter', () => {
    const md = '---\r\n---\r\nBody'
    const fm = parseFrontmatter(md)
    assert.ok(fm)
    assert.deepEqual(fm.data, {})
    assert.deepEqual(fm.tags, [])
  })

  it('returns error gracefully when YAML is malformed', () => {
    const md = '---\ntags: [unclosed\n---\n# Title'
    const fm = parseFrontmatter(md)
    assert.ok(fm)
    assert.ok(fm.error)
    assert.deepEqual(fm.tags, [])
  })

  it('ignores horizontal rule later in document', () => {
    const md = '# Heading\n\n---\n\nText'
    assert.equal(parseFrontmatter(md), null)
  })
})

describe('stripCodeAndFrontmatter', () => {
  it('preserves exact string length and line count while masking code and YAML', () => {
    const md = [
      '---',
      'tags: [#yamlTag]',
      '---',
      'Normal #realTag `inline #fakeTag [[Fake]]` text',
      '```ts',
      'const a = "#codeTag [[NotALink]]"',
      '```',
      'End [[RealLink]]'
    ].join('\n')

    const masked = stripCodeAndFrontmatter(md)
    assert.equal(masked.length, md.length)
    assert.equal(masked.split('\n').length, md.split('\n').length)
    assert.equal(masked.includes('#yamlTag'), false)
    assert.equal(masked.includes('#fakeTag'), false)
    assert.equal(masked.includes('#codeTag'), false)
    assert.equal(masked.includes('NotALink'), false)
    assert.equal(masked.includes('#realTag'), true)
    assert.equal(masked.includes('[[RealLink]]'), true)
  })
})

describe('extractHeadings & extractTags', () => {
  it('extracts headings outside code blocks with 1-based line numbers', () => {
    const md = [
      '---',
      'title: Test',
      '---',
      '# Title One',
      '```bash',
      '# Not a heading',
      '```',
      '## Storage Design ##'
    ].join('\n')

    assert.deepEqual(extractHeadings(md), [
      { level: 1, text: 'Title One', line: 4 },
      { level: 2, text: 'Storage Design', line: 8 }
    ])
  })

  it('extracts frontmatter and inline tags while ignoring code, URLs, headings, and pure digits', () => {
    const md = [
      '---',
      'tags: [project/obsidian-lite, Docs]',
      '---',
      '# Heading Title',
      'Inline #guide/quickstart and #中文标签 plus `#ignoredTag`',
      'See https://example.com/page#fragment and [[Note#Section]] and #12345',
      '```css',
      'color: #ff00aa; /* #cssTag */',
      '```'
    ].join('\n')

    const tags = extractTags(md)
    assert.deepEqual(tags, [
      'project/obsidian-lite',
      'Docs',
      'guide/quickstart',
      '中文标签'
    ])
  })
})

describe('extractWikiLinks, resolveWikiTarget, and rewriteWikiLinksOnRename', () => {
  const notes: Record<string, NoteMeta> = {
    'Welcome.md': parseNoteMeta('Welcome.md', '# Welcome\nSee [[Architecture]].', 1),
    'Projects/Architecture.md': parseNoteMeta(
      'Projects/Architecture.md',
      '---\naliases: [Arch Spec]\n---\n# Architecture\n## Storage Design',
      1
    ),
    'Notes/Sub/Deep.md': parseNoteMeta('Notes/Sub/Deep.md', '# Deep', 1),
    'Sub/Deep.md': parseNoteMeta('Sub/Deep.md', '# Shorter Deep', 1)
  }

  it('extracts wiki links with headings, aliases, and escaped table pipes while ignoring image embeds', () => {
    const md = [
      'Link [[Math & Tables]]',
      'Table cell [[Projects/Architecture#Storage Design\\|架构说明]]',
      'Embed ![[diagram.svg]]',
      'Code `[[Ignored]]`'
    ].join('\n')

    const links = extractWikiLinks(md)
    assert.equal(links.length, 2)
    assert.equal(links[0].target, 'Math & Tables')
    assert.equal(links[0].line, 1)
    assert.equal(links[1].target, 'Projects/Architecture')
    assert.equal(links[1].heading, 'Storage Design')
    assert.equal(links[1].alias, '架构说明')
    assert.equal(links[1].line, 2)
  })

  it('resolves exact path, shortest stem, relative path, and alias', () => {
    assert.equal(
      resolveWikiTarget('Projects/Architecture', 'Welcome.md', notes),
      'Projects/Architecture.md'
    )
    assert.equal(
      resolveWikiTarget('Architecture', 'Welcome.md', notes),
      'Projects/Architecture.md'
    )
    assert.equal(
      resolveWikiTarget('Arch Spec', 'Welcome.md', notes),
      'Projects/Architecture.md'
    )
    assert.equal(resolveWikiTarget('Deep', 'Welcome.md', notes), 'Sub/Deep.md')
    assert.equal(
      resolveWikiTarget('../Welcome', 'Projects/Architecture.md', notes),
      'Welcome.md'
    )
    assert.equal(resolveWikiTarget('Missing Note', 'Welcome.md', notes), null)
  })

  it('rewrites matching wiki links on rename preserving heading, alias, and ignoring code blocks', () => {
    const src = [
      'Go to [[Architecture]] or [[Projects/Architecture#Storage Design|说明]].',
      'In table: [[Architecture\\|表格别名]]',
      'In code: `[[Architecture]]`',
      '```md',
      '[[Projects/Architecture]]',
      '```'
    ].join('\n')

    const res = rewriteWikiLinksOnRename(
      src,
      'Projects/Architecture.md',
      'Projects/SystemDesign.md'
    )
    assert.equal(res.count, 3)
    assert.equal(res.content.includes('[[SystemDesign]]'), true)
    assert.equal(res.content.includes('[[Projects/SystemDesign#Storage Design|说明]]'), true)
    assert.equal(res.content.includes('[[SystemDesign\\|表格别名]]'), true)
    assert.equal(res.content.includes('`[[Architecture]]`'), true)
    assert.equal(res.content.includes('```md\n[[Projects/Architecture]]\n```'), true)
  })
})

describe('buildTagTree, resolveAttachmentTarget & resolveCodeLanguage', () => {
  it('builds nested tag tree with deduplicated note counts', () => {
    const notes: Record<string, NoteMeta> = {
      'A.md': parseNoteMeta('A.md', '#guide #guide/quickstart', 1),
      'B.md': parseNoteMeta('B.md', '#guide/advanced', 1)
    }
    const { tagTree, allTags } = buildTagTree(notes)
    assert.equal(tagTree.length, 1)
    assert.equal(tagTree[0].name, 'guide')
    assert.equal(tagTree[0].count, 2)
    assert.deepEqual(
      tagTree[0].children.map((c) => c.fullTag),
      ['guide/advanced', 'guide/quickstart']
    )
    assert.equal(allTags.length, 3)
  })

  it('resolves attachment paths from vault root, relative folder, and shortest filename', () => {
    const attachments = ['assets/diagram.svg', 'Projects/assets/diagram.svg', 'cover.png']
    assert.equal(
      resolveAttachmentTarget('assets/diagram.svg', 'Welcome.md', attachments),
      'assets/diagram.svg'
    )
    assert.equal(
      resolveAttachmentTarget('../cover.png', 'Projects/Architecture.md', attachments),
      'cover.png'
    )
    assert.equal(
      resolveAttachmentTarget('diagram.svg', 'Notes/Other.md', attachments),
      'assets/diagram.svg'
    )
    assert.equal(
      resolveAttachmentTarget('https://example.com/a.png', 'Welcome.md', attachments),
      null
    )
  })

  it('resolves built-in code fence languages cleanly', () => {
    assert.ok(resolveCodeLanguage('typescript'))
    assert.ok(resolveCodeLanguage('PY'))
    assert.ok(resolveCodeLanguage('bash title="run"'))
    assert.equal(resolveCodeLanguage(''), null)
    assert.equal(resolveCodeLanguage('unknown-lang'), null)
  })
})
