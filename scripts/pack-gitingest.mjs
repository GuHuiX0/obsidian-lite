import { readdirSync, readFileSync, statSync, writeFileSync } from 'fs'
import path from 'path'

const rootDir = path.resolve(process.cwd())
const outFile = path.join(rootDir, 'gitingest.txt')

const EXCLUDED_DIRS = new Set(['node_modules', 'out', 'dist', '.git', '.vite'])
const EXCLUDED_EXTS = new Set(['.zip', '.exe', '.tsbuildinfo'])
const EXCLUDED_FILES = new Set(['pnpm-lock.yaml', 'gitingest.txt', 'AI_DEPLOY_INSTRUCTION.md', 'Thumbs.db', '.DS_Store'])

function collectRelFiles(dir, prefix = '', acc = []) {
  const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) =>
    a.name.localeCompare(b.name)
  )
  for (const entry of entries) {
    const abs = path.join(dir, entry.name)
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue
      collectRelFiles(abs, rel, acc)
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase()
      if (EXCLUDED_EXTS.has(ext)) continue
      if (EXCLUDED_FILES.has(entry.name)) continue
      acc.push(rel)
    }
  }
  return acc
}

function buildTreeLines(relPaths) {
  const root = new Map()
  for (const rel of relPaths) {
    const parts = rel.split('/')
    let cur = root
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]
      const isFile = i === parts.length - 1
      if (!cur.has(part)) {
        cur.set(part, isFile ? null : new Map())
      }
      const next = cur.get(part)
      if (next) cur = next
    }
  }

  const lines = ['Directory structure:', '└── obsidian-lite/']

  function walk(nodeMap, indent) {
    const entries = [...nodeMap.entries()].sort(([aName, aVal], [bName, bVal]) => {
      const aDir = aVal !== null
      const bDir = bVal !== null
      if (aDir !== bDir) return aDir ? -1 : 1
      return aName.localeCompare(bName)
    })

    entries.forEach(([name, child], idx) => {
      const isLast = idx === entries.length - 1
      const connector = isLast ? '└── ' : '├── '
      const suffix = child !== null ? '/' : ''
      lines.push(`${indent}${connector}${name}${suffix}`)
      if (child !== null) {
        walk(child, `${indent}${isLast ? '    ' : '│   '}`)
      }
    })
  }

  walk(root, '    ')
  return lines.join('\n')
}

const files = collectRelFiles(rootDir).sort((a, b) => a.localeCompare(b))
const parts = [buildTreeLines(files) + '\n\n']

for (const rel of files) {
  const abs = path.join(rootDir, ...rel.split('/'))
  const raw = readFileSync(abs, 'utf8').replace(/\r\n/g, '\n')
  parts.push(
    '================================================\n' +
      `FILE: ${rel}\n` +
      '================================================\n' +
      raw +
      '\n\n'
  )
}

writeFileSync(outFile, parts.join(''), 'utf8')

const sizeKb = (statSync(outFile).size / 1024).toFixed(1)
console.log(`Generated: ${outFile}`)
console.log(`Total files packed: ${files.length}`)
console.log(`Bundle size: ${sizeKb} KB`)
