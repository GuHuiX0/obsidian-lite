import * as esbuild from 'esbuild'
import { spawnSync } from 'child_process'
import { mkdtempSync, readdirSync, rmSync } from 'fs'
import { tmpdir } from 'os'
import path from 'path'

const root = process.cwd()
const testsDir = path.resolve(root, 'tests')
const testFiles = readdirSync(testsDir)
  .filter((name) => name.endsWith('.test.ts'))
  .map((name) => path.join(testsDir, name))

if (testFiles.length === 0) {
  console.error('No *.test.ts files found in tests/')
  process.exit(1)
}

const outDir = mkdtempSync(path.join(tmpdir(), 'obsidian-lite-tests-'))

try {
  await esbuild.build({
    entryPoints: testFiles,
    outdir: outDir,
    outExtension: { '.js': '.cjs' },
    bundle: true,
    platform: 'node',
    target: 'node22',
    format: 'cjs',
    external: ['electron'],
    tsconfig: path.resolve(root, 'tsconfig.node.json'),
    alias: {
      '@shared': path.resolve(root, 'src/shared'),
      '@renderer': path.resolve(root, 'src/renderer/src')
    }
  })

  const compiled = readdirSync(outDir)
    .filter((name) => name.endsWith('.cjs'))
    .map((name) => path.join(outDir, name))

  const res = spawnSync(process.execPath, ['--test', ...compiled], {
    stdio: 'inherit'
  })
  process.exitCode = res.status ?? 1
} finally {
  rmSync(outDir, { recursive: true, force: true })
}
