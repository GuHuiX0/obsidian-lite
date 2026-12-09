import { app, BrowserWindow, net, protocol, shell } from 'electron'
import { existsSync } from 'fs'
import { stat } from 'fs/promises'
import path from 'path'
import { pathToFileURL } from 'url'
import { dirnamePosix, joinPosixPath, resolveAttachmentTarget } from '@shared/markdownParser'
import { clampWindowBounds, loadAppConfig, saveAppConfig } from './appConfig'
import { VaultController } from './ipc'
import { resolveSafeVaultPath } from './vaultFs'

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'vault-asset',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      bypassCSP: false,
      corsEnabled: true
    }
  }
])

app.commandLine.appendSwitch('high-dpi-support', '1')

let mainWindow: BrowserWindow | null = null
let controller: VaultController | null = null

function parseCliVaultArg(): string | null {
  for (const arg of process.argv.slice(1)) {
    if (arg.startsWith('--vault=')) {
      const val = arg.slice('--vault='.length).trim().replace(/^["']|["']$/g, '')
      if (val) return path.resolve(val)
    }
  }
  return null
}

async function resolveAssetResponse(request: Request): Promise<Response> {
  const vaultPath = controller?.getVaultPath()
  if (!vaultPath || !controller) {
    return new Response('No vault opened', { status: 404 })
  }

  let url: URL
  try {
    url = new URL(request.url)
  } catch {
    return new Response('Invalid asset URL', { status: 400 })
  }

  const rawTarget = decodeURIComponent(url.pathname.replace(/^\/+/, ''))
  const fromNote = url.searchParams.get('from') ?? ''

  const snapshot = controller.index.getSnapshot()
  let resolvedRel = resolveAttachmentTarget(rawTarget, fromNote, snapshot.attachments)

  if (!resolvedRel) {
    // Fallback check on disk in case attachment was added right before watcher scan
    const clean = rawTarget.replace(/\\/g, '/').replace(/^\.\//, '')
    const candidates = fromNote
      ? [joinPosixPath(dirnamePosix(fromNote), clean), clean]
      : [clean]
    for (const candidate of candidates) {
      if (!candidate) continue
      try {
        const abs = resolveSafeVaultPath(vaultPath, candidate)
        const st = await stat(abs)
        if (st.isFile()) {
          resolvedRel = candidate
          break
        }
      } catch {
        // Ignore invalid/missing candidates
      }
    }
  }

  if (!resolvedRel) {
    return new Response('Asset not found', { status: 404 })
  }

  try {
    const absPath = resolveSafeVaultPath(vaultPath, resolvedRel)
    return net.fetch(pathToFileURL(absPath).toString())
  } catch {
    return new Response('Asset access denied', { status: 403 })
  }
}

async function createWindow(): Promise<void> {
  const config = await loadAppConfig()
  controller = new VaultController(config)

  const cliVault = parseCliVaultArg()
  const initialVault = cliVault ?? config.lastVault
  if (initialVault) {
    await controller.openVault(initialVault)
  }

  const bounds = clampWindowBounds(config.windowBounds)
  const bg = config.settings.theme === 'light' ? '#ffffff' : '#1e1e1e'
  const iconPath = path.join(
    __dirname,
    '../assets',
    process.platform === 'win32' ? 'icon.ico' : 'icon.png'
  )

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 820,
    minHeight: 560,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: bg,
    ...(existsSync(iconPath) ? { icon: iconPath } : {}),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  })

  controller.attachWindow(mainWindow)
  controller.registerIpcHandlers()

  if (bounds.isMaximized) {
    mainWindow.maximize()
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show()
  })

  mainWindow.webContents.on('did-finish-load', () => {
    if (!mainWindow || mainWindow.isDestroyed()) return
    mainWindow.webContents.setZoomFactor(1)
    mainWindow.webContents.setVisualZoomLevelLimits(1, 1).catch(() => undefined)
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })

  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', true)
  })

  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-changed', false)
  })

  let saveBoundsTimer: NodeJS.Timeout | null = null
  const persistBounds = (): void => {
    if (!mainWindow || mainWindow.isDestroyed() || !controller) return
    const cfg = controller.getConfig()
    const isMax = mainWindow.isMaximized()
    const normal = isMax ? mainWindow.getNormalBounds() : mainWindow.getBounds()
    cfg.windowBounds = {
      x: normal.x,
      y: normal.y,
      width: normal.width,
      height: normal.height,
      isMaximized: isMax
    }
    if (saveBoundsTimer) clearTimeout(saveBoundsTimer)
    saveBoundsTimer = setTimeout(() => {
      void saveAppConfig(cfg).catch(() => undefined)
    }, 300)
  }

  mainWindow.on('resize', persistBounds)
  mainWindow.on('move', persistBounds)
  mainWindow.on('close', () => {
    if (!mainWindow || !controller) return
    const cfg = controller.getConfig()
    const isMax = mainWindow.isMaximized()
    const normal = isMax ? mainWindow.getNormalBounds() : mainWindow.getBounds()
    cfg.windowBounds = {
      x: normal.x,
      y: normal.y,
      width: normal.width,
      height: normal.height,
      isMaximized: isMax
    }
    void saveAppConfig(cfg).catch(() => undefined)
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    await mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(async () => {
  if (process.platform === 'win32') {
    app.setAppUserModelId('com.obsidianlite.desktop')
  }
  protocol.handle('vault-asset', (request) => resolveAssetResponse(request))
  await createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      void createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  controller?.dispose()
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
