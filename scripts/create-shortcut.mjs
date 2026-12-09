import { execFileSync } from 'child_process'
import { existsSync, mkdirSync } from 'fs'
import path from 'path'
import { generateIcons } from './generate-icon.mjs'

if (process.platform !== 'win32') {
  console.error('scripts/create-shortcut.mjs only supports Windows.')
  process.exit(1)
}

const root = path.resolve(process.cwd())
const electronExe = path.join(root, 'node_modules', 'electron', 'dist', 'electron.exe')
if (!existsSync(electronExe)) {
  console.error(
    'Electron binary not found at node_modules/electron/dist/electron.exe. Run "node node_modules/electron/install.js" first.'
  )
  process.exit(1)
}

const assetsDir = path.join(root, 'out', 'assets')
const iconPath = path.join(assetsDir, 'icon.ico')
if (!existsSync(iconPath)) {
  generateIcons(assetsDir)
}

let customOut = null
for (const arg of process.argv.slice(2)) {
  if (arg.startsWith('--out=')) {
    customOut = path.resolve(arg.slice('--out='.length).trim().replace(/^["']|["']$/g, ''))
  }
}

const esc = (s) => s.replace(/'/g, "''")

const targetExpr = customOut
  ? `'${esc(customOut)}'`
  : "Join-Path ([Environment]::GetFolderPath('Desktop')) 'Obsidian Lite.lnk'"

if (customOut) {
  mkdirSync(path.dirname(customOut), { recursive: true })
}

const ps = [
  `$lnk = ${targetExpr}`,
  '$ws = New-Object -ComObject WScript.Shell',
  '$sc = $ws.CreateShortcut($lnk)',
  `$sc.TargetPath = '${esc(electronExe)}'`,
  "$sc.Arguments = '.'",
  `$sc.WorkingDirectory = '${esc(root)}'`,
  `$sc.IconLocation = '${esc(iconPath)},0'`,
  "$sc.Description = 'Obsidian Lite'",
  '$sc.Save()',
  'Write-Output $lnk'
].join('; ')

const created = execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', ps], {
  encoding: 'utf8'
}).trim()

console.log(`Desktop shortcut created: ${created}`)
console.log(`Target: "${electronExe}" .`)
console.log(`Icon: ${iconPath}`)
