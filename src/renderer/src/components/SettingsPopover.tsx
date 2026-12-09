import { useEffect, useRef } from 'react'
import type { AppSettings, FontFamilyPreset, ThemeMode, UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'

interface SettingsPopoverProps {
  settings: AppSettings
  onUpdate: (partial: Partial<AppSettings>) => void
  onClose: () => void
}

export function SettingsPopover({
  settings,
  onUpdate,
  onClose
}: SettingsPopoverProps) {
  const popRef = useRef<HTMLDivElement | null>(null)
  const t = getMessages(settings.language).settings

  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  return (
    <div ref={popRef} className="settings-popover" role="dialog">
      <div className="settings-title">{t.title}</div>

      <label className="setting-row">
        <span>{t.language}</span>
        <select
          className="setting-select"
          data-testid="language-select"
          value={settings.language}
          onChange={(e) => onUpdate({ language: e.target.value as UILanguage })}
        >
          <option value="zh">中文 (简体)</option>
          <option value="en">English</option>
        </select>
      </label>

      <label className="setting-row">
        <span>{t.theme}</span>
        <select
          className="setting-select"
          value={settings.theme}
          onChange={(e) => onUpdate({ theme: e.target.value as ThemeMode })}
        >
          <option value="dark">{t.themeDark}</option>
          <option value="light">{t.themeLight}</option>
        </select>
      </label>

      <label className="setting-row">
        <span>{t.fontFamily}</span>
        <select
          className="setting-select"
          value={settings.fontFamily}
          onChange={(e) => onUpdate({ fontFamily: e.target.value as FontFamilyPreset })}
        >
          <option value="system">{t.fontSystem}</option>
          <option value="yahei">{t.fontYahei}</option>
          <option value="mono">{t.fontMono}</option>
        </select>
      </label>

      <label className="setting-row">
        <span>{t.fontSize(settings.fontSize)}</span>
        <div className="setting-range-group">
          <input
            type="range"
            min={13}
            max={22}
            step={1}
            value={settings.fontSize}
            onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
          />
        </div>
      </label>

      <label className="setting-row">
        <span>{t.editorMaxWidth(settings.editorMaxWidth)}</span>
        <div className="setting-range-group">
          <input
            type="range"
            min={580}
            max={1100}
            step={20}
            value={settings.editorMaxWidth}
            onChange={(e) => onUpdate({ editorMaxWidth: Number(e.target.value) })}
          />
        </div>
      </label>

      <label className="setting-row">
        <span>{t.autoUpdateLinks}</span>
        <input
          type="checkbox"
          checked={settings.autoUpdateLinksOnRename}
          onChange={(e) => onUpdate({ autoUpdateLinksOnRename: e.target.checked })}
        />
      </label>
    </div>
  )
}
