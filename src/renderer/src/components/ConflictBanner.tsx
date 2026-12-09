import type { UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'

interface ConflictBannerProps {
  language: UILanguage
  relPath: string
  onKeepMine: () => void
  onReloadDisk: () => void
}

export function ConflictBanner({
  language,
  relPath,
  onKeepMine,
  onReloadDisk
}: ConflictBannerProps) {
  const t = getMessages(language).conflict
  return (
    <div className="conflict-banner" role="alert">
      <span className="conflict-banner-msg">
        <strong>{relPath}</strong> {t.messagePrefix}
      </span>
      <div className="conflict-banner-actions">
        <button type="button" className="btn-small" onClick={onReloadDisk}>
          {t.reloadDisk}
        </button>
        <button type="button" className="btn-small is-primary" onClick={onKeepMine}>
          {t.overwriteMine}
        </button>
      </div>
    </div>
  )
}
