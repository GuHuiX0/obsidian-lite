import {
  ArrowLeft,
  ArrowRight,
  Code2,
  Copy,
  Eye,
  Minus,
  PanelLeft,
  Search,
  SlidersHorizontal,
  Square,
  X
} from './Icons'
import type { SaveStatus } from '@renderer/hooks/useVault'

interface TitleBarProps {
  sidebarOpen: boolean
  onToggleSidebar: () => void
  canGoBack: boolean
  canGoForward: boolean
  onGoBack: () => void
  onGoForward: () => void
  activeNoteRelPath: string | null
  saveStatus: SaveStatus
  livePreview: boolean
  onToggleLivePreview: () => void
  onOpenQuickSwitcher: () => void
  settingsOpen: boolean
  onToggleSettings: () => void
  isMaximized: boolean
}

export function TitleBar({
  sidebarOpen,
  onToggleSidebar,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  activeNoteRelPath,
  saveStatus,
  livePreview,
  onToggleLivePreview,
  onOpenQuickSwitcher,
  settingsOpen,
  onToggleSettings,
  isMaximized
}: TitleBarProps) {
  const parts = activeNoteRelPath ? activeNoteRelPath.split('/') : []

  const saveLabel =
    saveStatus === 'saving'
      ? '保存中...'
      : saveStatus === 'dirty'
        ? '未保存'
        : saveStatus === 'conflict'
          ? '存在冲突'
          : '已保存'

  return (
    <header className="titlebar">
      <div className="titlebar-left">
        <button
          type="button"
          className={`icon-btn${sidebarOpen ? ' is-active' : ''}`}
          title="切换侧边栏 (Ctrl+\\)"
          onClick={onToggleSidebar}
        >
          <PanelLeft size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="后退 (Alt+Left)"
          disabled={!canGoBack}
          onClick={onGoBack}
        >
          <ArrowLeft size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title="前进 (Alt+Right)"
          disabled={!canGoForward}
          onClick={onGoForward}
        >
          <ArrowRight size={15} />
        </button>
      </div>

      <div className="titlebar-center">
        {activeNoteRelPath ? (
          <>
            <div className="titlebar-breadcrumb" title={activeNoteRelPath}>
              {parts.map((part, idx) => {
                const isLast = idx === parts.length - 1
                const label = isLast ? part.replace(/\.md$/i, '') : part
                return (
                  <span key={`${part}-${idx}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    {idx > 0 && <span className="breadcrumb-sep">/</span>}
                    <span className={`breadcrumb-part${isLast ? ' is-active' : ''}`}>{label}</span>
                  </span>
                )
              })}
            </div>
            <span className={`save-badge${saveStatus === 'dirty' || saveStatus === 'conflict' ? ' is-dirty' : ''}`}>
              {saveLabel}
            </span>
          </>
        ) : (
          <span className="breadcrumb-part">Obsidian Lite</span>
        )}
      </div>

      <div className="titlebar-right">
        <button
          type="button"
          className={`mode-pill-btn${livePreview ? ' is-live' : ''}`}
          title="切换 Live Preview / Source Mode (Ctrl+E)"
          onClick={onToggleLivePreview}
        >
          {livePreview ? <Eye size={13} /> : <Code2 size={13} />}
          <span>{livePreview ? 'Live Preview' : 'Source'}</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          title="Quick Switcher (Ctrl+O)"
          onClick={onOpenQuickSwitcher}
        >
          <Search size={15} />
        </button>

        <button
          type="button"
          className={`icon-btn${settingsOpen ? ' is-active' : ''}`}
          title="设置"
          onClick={onToggleSettings}
        >
          <SlidersHorizontal size={15} />
        </button>

        <div className="win-controls">
          <button
            type="button"
            className="win-btn"
            aria-label="最小化"
            onClick={() => void window.vaultApi.minimizeWindow()}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="win-btn"
            aria-label={isMaximized ? '还原' : '最大化'}
            onClick={() => void window.vaultApi.toggleMaximizeWindow()}
          >
            {isMaximized ? <Copy size={12} /> : <Square size={12} />}
          </button>
          <button
            type="button"
            className="win-btn is-close"
            aria-label="关闭"
            onClick={() => void window.vaultApi.closeWindow()}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </header>
  )
}
