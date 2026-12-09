import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppSettings,
  FileTreeNode,
  VaultApi,
  VaultIndexSnapshot
} from '@shared/types'

function subscribe<T>(channel: string, callback: (payload: T) => void): () => void {
  const listener = (_event: Electron.IpcRendererEvent, payload: T): void => {
    callback(payload)
  }
  ipcRenderer.on(channel, listener)
  return () => {
    ipcRenderer.removeListener(channel, listener)
  }
}

const vaultApi: VaultApi = {
  getInitialState: () => ipcRenderer.invoke('vault:get-initial-state'),
  pickVaultFolder: () => ipcRenderer.invoke('vault:pick-folder'),
  openVault: (vaultPath: string) => ipcRenderer.invoke('vault:open', vaultPath),
  createVault: (parentDir: string, name: string) =>
    ipcRenderer.invoke('vault:create', parentDir, name),
  removeRecentVault: (vaultPath: string) =>
    ipcRenderer.invoke('vault:remove-recent', vaultPath),
  getTree: () => ipcRenderer.invoke('vault:get-tree'),
  getIndex: () => ipcRenderer.invoke('vault:get-index'),
  getBacklinks: (relPath: string) => ipcRenderer.invoke('vault:get-backlinks', relPath),
  readNote: (relPath: string) => ipcRenderer.invoke('note:read', relPath),
  saveNote: (relPath: string, content: string, expectedHash?: string, forceOverwrite?: boolean) =>
    ipcRenderer.invoke('note:save', relPath, content, expectedHash, forceOverwrite),
  createNote: (parentRelDir: string, name: string, initialContent?: string) =>
    ipcRenderer.invoke('note:create', parentRelDir, name, initialContent),
  createFolder: (parentRelDir: string, name: string) =>
    ipcRenderer.invoke('folder:create', parentRelDir, name),
  renameItem: (relPath: string, newName: string, updateLinks?: boolean) =>
    ipcRenderer.invoke('item:rename', relPath, newName, updateLinks),
  deleteItem: (relPath: string) => ipcRenderer.invoke('item:delete', relPath),
  revealItem: (relPath: string) => ipcRenderer.invoke('item:reveal', relPath),
  updateSettings: (partial: Partial<AppSettings>) =>
    ipcRenderer.invoke('config:update-settings', partial),
  saveExpandedFolders: (vaultPath: string, expanded: string[]) =>
    ipcRenderer.invoke('config:save-expanded', vaultPath, expanded),
  minimizeWindow: () => ipcRenderer.invoke('window:minimize'),
  toggleMaximizeWindow: () => ipcRenderer.invoke('window:maximize-toggle'),
  closeWindow: () => ipcRenderer.invoke('window:close'),
  isWindowMaximized: () => ipcRenderer.invoke('window:is-maximized'),
  onTreeChanged: (cb) => subscribe<FileTreeNode[]>('vault:tree-changed', cb),
  onIndexUpdated: (cb) => subscribe<VaultIndexSnapshot>('vault:index-updated', cb),
  onExternalFileChanged: (cb) => subscribe<string>('vault:external-file-changed', cb),
  onWindowMaximizedChanged: (cb) => subscribe<boolean>('window:maximized-changed', cb)
}

contextBridge.exposeInMainWorld('vaultApi', vaultApi)
