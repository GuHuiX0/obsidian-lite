import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, copyFileSync, statSync } from 'fs'
import { join, relative, resolve, extname } from 'path'
import { tmpdir } from 'os'
import { execFileSync } from 'child_process'

const rootDir = resolve(process.cwd())
const outZip = join(rootDir, 'obsidian-lite-source.zip')

const EXCLUDED_DIRS = new Set(['node_modules', 'out', 'dist', '.git', '.vite'])
const EXCLUDED_EXTS = new Set(['.zip', '.exe'])

function collectFiles(dir, acc = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const abs = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue
      collectFiles(abs, acc)
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase()
      if (EXCLUDED_EXTS.has(ext)) continue
      if (entry.name === 'Thumbs.db' || entry.name === '.DS_Store') continue
      acc.push(abs)
    }
  }
  return acc
}

const files = collectFiles(rootDir)
if (files.length === 0) {
  console.error('No source files found to archive.')
  process.exit(1)
}

const stagingDir = mkdtempSync(join(tmpdir(), 'obsidian-lite-src-'))

try {
  for (const file of files) {
    const rel = relative(rootDir, file)
    const dest = join(stagingDir, rel)
    mkdirSync(join(dest, '..'), { recursive: true })
    copyFileSync(file, dest)
  }

  if (existsSync(outZip)) {
    rmSync(outZip, { force: true })
  }

  if (process.platform === 'win32') {
    const psScript = [
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      `[System.IO.Compression.ZipFile]::CreateFromDirectory('${stagingDir.replace(/'/g, "''")}', '${outZip.replace(/'/g, "''")}', [System.IO.Compression.CompressionLevel]::Optimal, $false)`
    ].join('; ')
    execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', psScript], { stdio: 'inherit' })
  } else {
    execFileSync('zip', ['-r', '-q', outZip, '.'], { cwd: stagingDir, stdio: 'inherit' })
  }

  let exeEntries = []
  let nodeModuleEntries = []
  let totalEntries = 0

  if (process.platform === 'win32') {
    const inspectPs = [
      'Add-Type -AssemblyName System.IO.Compression.FileSystem',
      `$z = [System.IO.Compression.ZipFile]::OpenRead('${outZip.replace(/'/g, "''")}')`,
      'try { $z.Entries | ForEach-Object { $_.FullName } } finally { $z.Dispose() }'
    ].join('; ')
    const rawList = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', inspectPs], {
      encoding: 'utf8'
    })
    const entries = rawList
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
    totalEntries = entries.length
    exeEntries = entries.filter((e) => e.toLowerCase().endsWith('.exe'))
    nodeModuleEntries = entries.filter((e) => /(^|[\\/])node_modules([\\/]|$)/i.test(e))
  } else {
    totalEntries = files.length
  }

  const sizeKb = (statSync(outZip).size / 1024).toFixed(1)
  console.log(`Archive created: ${outZip}`)
  console.log(`Total files packed: ${totalEntries}`)
  console.log(`Archive size: ${sizeKb} KB`)
  console.log(`Excluded .exe check: ${exeEntries.length === 0 ? 'PASS (0 .exe files)' : `FAIL (${exeEntries.join(', ')})`}`)
  console.log(
    `Excluded node_modules check: ${nodeModuleEntries.length === 0 ? 'PASS (0 node_modules entries)' : `FAIL (${nodeModuleEntries.join(', ')})`}`
  )

  if (exeEntries.length > 0 || nodeModuleEntries.length > 0) {
    process.exit(1)
  }
} finally {
  rmSync(stagingDir, { recursive: true, force: true })
}
