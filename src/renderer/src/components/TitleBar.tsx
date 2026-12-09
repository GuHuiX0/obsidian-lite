import {
  ArrowLeft,
  ArrowRight,
  BrandIcon,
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
import type { UILanguage } from '@shared/types'
import type { SaveStatus } from '@renderer/hooks/useVault'
import { getMessages } from '@renderer/i18n'

interface TitleBarProps {
  language: UILanguage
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
  language,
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
  const m = getMessages(language)
  const t = m.titleBar
  const parts = activeNoteRelPath ? activeNoteRelPath.split('/') : []

  const saveLabel =
    saveStatus === 'saving'
      ? m.saveBadge.saving
      : saveStatus === 'dirty'
        ? m.saveBadge.dirty
        : saveStatus === 'conflict'
          ? m.saveBadge.conflict
          : m.saveBadge.saved

  return (
    <header className="titlebar">
      <div className="titlebar-left">
        <span className="titlebar-brand" title="Obsidian Lite">
          <BrandIcon size={16} />
        </span>
        <button
          type="button"
          className={`icon-btn${sidebarOpen ? ' is-active' : ''}`}
          title={t.toggleSidebar}
          onClick={onToggleSidebar}
        >
          <PanelLeft size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title={t.back}
          disabled={!canGoBack}
          onClick={onGoBack}
        >
          <ArrowLeft size={15} />
        </button>
        <button
          type="button"
          className="icon-btn"
          title={t.forward}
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
                  <span
                    key={`${part}-${idx}`}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  >
                    {idx > 0 && <span className="breadcrumb-sep">/</span>}
                    <span className={`breadcrumb-part${isLast ? ' is-active' : ''}`}>{label}</span>
                  </span>
                )
              })}
            </div>
            <span
              className={`save-badge${saveStatus === 'dirty' || saveStatus === 'conflict' ? ' is-dirty' : ''}`}
            >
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
          title={t.toggleMode}
          onClick={onToggleLivePreview}
        >
          {livePreview ? <Eye size={13} /> : <Code2 size={13} />}
          <span>{livePreview ? t.livePreview : t.sourceMode}</span>
        </button>

        <button
          type="button"
          className="icon-btn"
          title={t.quickSwitcher}
          onClick={onOpenQuickSwitcher}
        >
          <Search size={15} />
        </button>

        <button
          type="button"
          className={`icon-btn${settingsOpen ? ' is-active' : ''}`}
          title={t.settings}
          onClick={onToggleSettings}
        >
          <SlidersHorizontal size={15} />
        </button>

        <div className="win-controls">
          <button
            type="button"
            className="win-btn"
            aria-label={t.minimize}
            onClick={() => void window.vaultApi.minimizeWindow()}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="win-btn"
            aria-label={isMaximized ? t.restore : t.maximize}
            onClick={() => void window.vaultApi.toggleMaximizeWindow()}
          >
            {isMaximized ? <Copy size={12} /> : <Square size={12} />}
          </button>
          <button
            type="button"
            className="win-btn is-close"
            aria-label={t.close}
            onClick={() => void window.vaultApi.closeWindow()}
          >
            <X size={15} />
          </button>
        </div>
      </div>
    </header>
  )
}
