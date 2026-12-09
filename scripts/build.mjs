import * as esbuild from 'esbuild'
import { copyFileSync, mkdirSync, rmSync, watch } from 'fs'
import path from 'path'
import { generateIcons } from './generate-icon.mjs'

const isWatch = process.argv.includes('--watch')
const root = process.cwd()

const sharedAlias = {
  '@shared': path.resolve(root, 'src/shared'),
  '@renderer': path.resolve(root, 'src/renderer/src')
}

function copyHtml() {
  mkdirSync(path.resolve(root, 'out/renderer'), { recursive: true })
  copyFileSync(
    path.resolve(root, 'src/renderer/index.html'),
    path.resolve(root, 'out/renderer/index.html')
  )
}

const mainOptions = {
  entryPoints: [path.resolve(root, 'src/main/index.ts')],
  outfile: path.resolve(root, 'out/main/index.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  tsconfig: path.resolve(root, 'tsconfig.node.json'),
  alias: sharedAlias,
  minify: !isWatch,
  sourcemap: isWatch
}

const preloadOptions = {
  entryPoints: [path.resolve(root, 'src/preload/index.ts')],
  outfile: path.resolve(root, 'out/preload/index.js'),
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  external: ['electron'],
  tsconfig: path.resolve(root, 'tsconfig.node.json'),
  alias: sharedAlias,
  minify: !isWatch,
  sourcemap: isWatch
}

const rendererOptions = {
  entryPoints: [path.resolve(root, 'src/renderer/src/main.tsx')],
  outdir: path.resolve(root, 'out/renderer/assets'),
  entryNames: 'main',
  assetNames: 'fonts/[name]-[hash]',
  bundle: true,
  platform: 'browser',
  target: 'chrome130',
  format: 'iife',
  jsx: 'automatic',
  tsconfig: path.resolve(root, 'tsconfig.web.json'),
  alias: sharedAlias,
  loader: {
    '.woff2': 'file',
    '.woff': 'file',
    '.ttf': 'file',
    '.svg': 'file',
    '.png': 'file'
  },
  minify: !isWatch,
  sourcemap: isWatch
}

async function run() {
  if (!isWatch) {
    rmSync(path.resolve(root, 'out'), { recursive: true, force: true })
  }

  generateIcons(path.resolve(root, 'out/assets'))
  copyHtml()

  if (isWatch) {
    const [ctxMain, ctxPreload, ctxRenderer] = await Promise.all([
      esbuild.context(mainOptions),
      esbuild.context(preloadOptions),
      esbuild.context(rendererOptions)
    ])
    await Promise.all([ctxMain.watch(), ctxPreload.watch(), ctxRenderer.watch()])
    watch(path.resolve(root, 'src/renderer/index.html'), () => {
      try {
        copyHtml()
      } catch {
        // Ignore transient editor save locks
      }
    })
    console.log('Watching main, preload, and renderer with esbuild...')
    return
  }

  const start = Date.now()
  await Promise.all([
    esbuild.build(mainOptions),
    esbuild.build(preloadOptions),
    esbuild.build(rendererOptions)
  ])
  console.log(`Built out/main, out/preload, out/renderer in ${Date.now() - start}ms`)
}

run().catch((err) => {
  console.error(err)
  process.exit(1)
})
