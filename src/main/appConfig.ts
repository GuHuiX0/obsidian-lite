import { app, screen } from 'electron'
import { readFile } from 'fs/promises'
import path from 'path'
import type { AppSettings } from '@shared/types'
import { atomicWriteFile } from './vaultFs'

export interface WindowBounds {
  x?: number
  y?: number
  width: number
  height: number
  isMaximized?: boolean
}

export interface PersistedAppConfig {
  recentVaults: string[]
  lastVault: string | null
  windowBounds: WindowBounds
  expandedFolders: Record<string, string[]>
  settings: AppSettings
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  language: 'zh',
  fontFamily: 'system',
  fontSize: 15,
  editorMaxWidth: 760,
  autoUpdateLinksOnRename: true,
  livePreview: true
}

const DEFAULT_CONFIG: PersistedAppConfig = {
  recentVaults: [],
  lastVault: null,
  windowBounds: {
    width: 1280,
    height: 820,
    isMaximized: false
  },
  expandedFolders: {},
  settings: { ...DEFAULT_SETTINGS }
}

function getConfigPath(): string {
  return path.join(app.getPath('userData'), 'obsidian-lite-config.json')
}

export function clampWindowBounds(bounds: WindowBounds): WindowBounds {
  const width = Math.max(820, Math.round(bounds.width || 1280))
  const height = Math.max(560, Math.round(bounds.height || 820))

  if (typeof bounds.x === 'number' && typeof bounds.y === 'number') {
    const display = screen.getDisplayMatching({
      x: bounds.x,
      y: bounds.y,
      width,
      height
    })
    const workArea = display.workArea
    const clampedW = Math.min(width, workArea.width)
    const clampedH = Math.min(height, workArea.height)
    const clampedX = Math.max(workArea.x, Math.min(bounds.x, workArea.x + workArea.width - 120))
    const clampedY = Math.max(workArea.y, Math.min(bounds.y, workArea.y + workArea.height - 80))
    return {
      x: clampedX,
      y: clampedY,
      width: clampedW,
      height: clampedH,
      isMaximized: Boolean(bounds.isMaximized)
    }
  }

  return {
    width,
    height,
    isMaximized: Boolean(bounds.isMaximized)
  }
}

export async function loadAppConfig(): Promise<PersistedAppConfig> {
  try {
    const raw = await readFile(getConfigPath(), 'utf8')
    const parsed = JSON.parse(raw) as Partial<PersistedAppConfig>
    const settings: AppSettings = {
      theme: parsed.settings?.theme === 'light' ? 'light' : 'dark',
      language: parsed.settings?.language === 'en' ? 'en' : 'zh',
      fontFamily:
        parsed.settings?.fontFamily === 'yahei' || parsed.settings?.fontFamily === 'mono'
          ? parsed.settings.fontFamily
          : 'system',
      fontSize:
        typeof parsed.settings?.fontSize === 'number'
          ? Math.max(13, Math.min(22, Math.round(parsed.settings.fontSize)))
          : DEFAULT_SETTINGS.fontSize,
      editorMaxWidth:
        typeof parsed.settings?.editorMaxWidth === 'number'
          ? Math.max(560, Math.min(1200, Math.round(parsed.settings.editorMaxWidth)))
          : DEFAULT_SETTINGS.editorMaxWidth,
      autoUpdateLinksOnRename:
        typeof parsed.settings?.autoUpdateLinksOnRename === 'boolean'
          ? parsed.settings.autoUpdateLinksOnRename
          : DEFAULT_SETTINGS.autoUpdateLinksOnRename,
      livePreview:
        typeof parsed.settings?.livePreview === 'boolean'
          ? parsed.settings.livePreview
          : DEFAULT_SETTINGS.livePreview
    }

    return {
      recentVaults: Array.isArray(parsed.recentVaults)
        ? parsed.recentVaults.filter((v): v is string => typeof v === 'string').slice(0, 8)
        : [],
      lastVault: typeof parsed.lastVault === 'string' ? parsed.lastVault : null,
      windowBounds: {
        ...DEFAULT_CONFIG.windowBounds,
        ...(parsed.windowBounds ?? {})
      },
      expandedFolders:
        parsed.expandedFolders && typeof parsed.expandedFolders === 'object'
          ? parsed.expandedFolders
          : {},
      settings
    }
  } catch {
    return {
      ...DEFAULT_CONFIG,
      settings: { ...DEFAULT_SETTINGS },
      expandedFolders: {},
      windowBounds: { ...DEFAULT_CONFIG.windowBounds }
    }
  }
}

export async function saveAppConfig(config: PersistedAppConfig): Promise<void> {
  await atomicWriteFile(getConfigPath(), JSON.stringify(config, null, 2))
}

export function pushRecentVault(recentVaults: string[], vaultPath: string): string[] {
  const norm = path.resolve(vaultPath)
  const filtered = recentVaults.filter((item) => item.toLowerCase() !== norm.toLowerCase())
  return [norm, ...filtered].slice(0, 8)
}

export function removeRecentVaultEntry(recentVaults: string[], targetPath: string): string[] {
  const norm = path.resolve(targetPath)
  return recentVaults.filter((item) => item.toLowerCase() !== norm.toLowerCase())
}
