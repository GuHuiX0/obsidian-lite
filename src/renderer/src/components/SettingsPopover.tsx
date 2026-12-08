import { useEffect, useRef } from 'react'
import type { AppSettings, FontFamilyPreset, ThemeMode } from '@shared/types'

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
      <div className="settings-title">外观与编辑器设置</div>

      <label className="setting-row">
        <span>主题模式</span>
        <select
          className="setting-select"
          value={settings.theme}
          onChange={(e) => onUpdate({ theme: e.target.value as ThemeMode })}
        >
          <option value="dark">Obsidian Dark</option>
          <option value="light">Obsidian Light</option>
        </select>
      </label>

      <label className="setting-row">
        <span>字体方案 (Windows 清晰度)</span>
        <select
          className="setting-select"
          value={settings.fontFamily}
          onChange={(e) => onUpdate({ fontFamily: e.target.value as FontFamilyPreset })}
        >
          <option value="system">Segoe UI + 微软雅黑 UI</option>
          <option value="yahei">微软雅黑 UI 优先</option>
          <option value="mono">Cascadia Mono / Consolas</option>
        </select>
      </label>

      <label className="setting-row">
        <span>正文字号 ({settings.fontSize}px)</span>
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
        <span>正文最大宽度 ({settings.editorMaxWidth}px)</span>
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
        <span>重命名时同步更新 Wiki Link</span>
        <input
          type="checkbox"
          checked={settings.autoUpdateLinksOnRename}
          onChange={(e) => onUpdate({ autoUpdateLinksOnRename: e.target.checked })}
        />
      </label>
    </div>
  )
}
