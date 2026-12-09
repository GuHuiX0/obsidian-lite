import assert from 'node:assert/strict'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'fs/promises'
import { afterEach, beforeEach, describe, it } from 'node:test'
import { tmpdir } from 'os'
import path from 'path'
import { pathToFileURL } from 'url'
import { atomicWriteFile, buildFileTree, resolveSafeVaultPath } from '../src/main/vaultFs'
import { VaultIndex } from '../src/main/vaultIndex'

let testVaultDir = ''

beforeEach(async () => {
  testVaultDir = await mkdtemp(path.join(tmpdir(), 'obsidian-lite-test-'))
})

afterEach(async () => {
  if (testVaultDir) {
    await rm(testVaultDir, { recursive: true, force: true })
  }
})

describe('resolveSafeVaultPath', () => {
  it('resolves valid paths inside the vault', () => {
    const resolved = resolveSafeVaultPath(testVaultDir, 'Projects/Architecture.md')
    assert.equal(resolved, path.resolve(testVaultDir, 'Projects', 'Architecture.md'))
  })

  it('rejects path traversal and absolute paths', () => {
    assert.throws(() => resolveSafeVaultPath(testVaultDir, '../outside.md'), /traversal/i)
    assert.throws(() => resolveSafeVaultPath(testVaultDir, 'a/../../outside.md'), /traversal/i)
    assert.throws(
      () => resolveSafeVaultPath(testVaultDir, path.resolve(tmpdir(), 'abs.md')),
      /traversal/i
    )
  })
})

describe('atomicWriteFile', () => {
  it('writes and overwrites cleanly without leaving temp files', async () => {
    const target = path.join(testVaultDir, 'nested', 'note.md')
    await atomicWriteFile(target, '# First')
    assert.equal(await readFile(target, 'utf8'), '# First')

    await atomicWriteFile(target, '# Updated Content')
    assert.equal(await readFile(target, 'utf8'), '# Updated Content')

    const files = await readdir(path.dirname(target))
    assert.deepEqual(files, ['note.md'])
  })
})

describe('buildFileTree', () => {
  it('filters .md files, preserves empty folders, skips ignored dirs, and sorts folders before files', async () => {
    await mkdir(path.join(testVaultDir, 'ZFolder'), { recursive: true })
    await mkdir(path.join(testVaultDir, 'EmptyFolder'), { recursive: true })
    await mkdir(path.join(testVaultDir, '.obsidian'), { recursive: true })
    await mkdir(path.join(testVaultDir, '.git'), { recursive: true })
    await mkdir(path.join(testVaultDir, 'assets'), { recursive: true })

    await writeFile(path.join(testVaultDir, 'beta.md'), '# Beta')
    await writeFile(path.join(testVaultDir, 'alpha.md'), '# Alpha')
    await writeFile(path.join(testVaultDir, '.obsidian', 'workspace.json'), '{}')
    await writeFile(path.join(testVaultDir, 'assets', 'pic.png'), 'png')
    await writeFile(path.join(testVaultDir, 'ZFolder', 'inner.md'), '# Inner')
    await writeFile(path.join(testVaultDir, '.obsidian-lite.tmp.123'), 'tmp')

    const tree = await buildFileTree(testVaultDir)
    assert.deepEqual(
      tree.map((n) => `${n.type}:${n.name}`),
      [
        'folder:assets',
        'folder:EmptyFolder',
        'folder:ZFolder',
        'file:alpha.md',
        'file:beta.md'
      ]
    )
    assert.deepEqual(
      tree[2].children?.map((n) => n.relPath),
      ['ZFolder/inner.md']
    )
  })
})

describe('VaultIndex', () => {
  it('indexes notes, attachments, backlinks, and propagates renames cleanly', async () => {
    await mkdir(path.join(testVaultDir, 'Projects'), { recursive: true })
    await mkdir(path.join(testVaultDir, 'assets'), { recursive: true })

    await writeFile(
      path.join(testVaultDir, 'Welcome.md'),
      '# Welcome\n\nCheck [[Arch]] and [[Projects/Arch#Specs|Design]].\n[[#SelfHeading]]\n'
    )
    await writeFile(
      path.join(testVaultDir, 'Projects', 'Arch.md'),
      '# Arch\n\n## Specs\nDetails here.\n'
    )
    await writeFile(path.join(testVaultDir, 'assets', 'img.png'), 'fake-png')

    const index = new VaultIndex()
    const snapshot = await index.fullScan(testVaultDir)

    assert.deepEqual(Object.keys(snapshot.notes).sort(), ['Projects/Arch.md', 'Welcome.md'])
    assert.deepEqual(snapshot.attachments, ['assets/img.png'])

    const backlinks = index.getBacklinks('Projects/Arch.md')
    assert.equal(backlinks.length, 2)
    assert.equal(backlinks[0].sourceRelPath, 'Welcome.md')
    assert.equal(backlinks[0].line, 3)

    // Self heading link should not appear as external backlink to self
    assert.deepEqual(index.getBacklinks('Welcome.md'), [])

    // Simulate file rename + propagation
    const updatedCount = await index.propagateRenameLinks(
      testVaultDir,
      'Projects/Arch.md',
      'Projects/Architecture.md'
    )
    assert.equal(updatedCount, 2)

    const updatedWelcome = await readFile(path.join(testVaultDir, 'Welcome.md'), 'utf8')
    assert.equal(updatedWelcome.includes('[[Architecture]]'), true)
    assert.equal(updatedWelcome.includes('[[Projects/Architecture#Specs|Design]]'), true)
  })
})

describe('generateIcons', () => {
  it('generates valid 256px PNG and 4-frame Windows ICO (16/32/48/256)', async () => {
    const mod = await import(pathToFileURL(path.resolve('scripts/generate-icon.mjs')).href)
    const assetsDir = path.join(testVaultDir, 'assets-out')
    const { pngPath, icoPath } = mod.generateIcons(assetsDir)

    const pngBuf = await readFile(pngPath)
    assert.deepEqual([...pngBuf.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10])
    assert.equal(pngBuf.toString('ascii', 12, 16), 'IHDR')
    assert.equal(pngBuf.readUInt32BE(16), 256)
    assert.equal(pngBuf.readUInt32BE(20), 256)

    const icoBuf = await readFile(icoPath)
    assert.equal(icoBuf.readUInt16LE(0), 0)
    assert.equal(icoBuf.readUInt16LE(2), 1)
    assert.equal(icoBuf.readUInt16LE(4), 4)
    assert.deepEqual(
      [icoBuf[6], icoBuf[22], icoBuf[38], icoBuf[54]],
      [16, 32, 48, 0]
    )
  })
})
