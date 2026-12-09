import { BrandIcon, FilePlus, FolderOpen, FolderPlus } from './Icons'
import type { UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'

interface EmptyStateProps {
  language: UILanguage
  hasVault: boolean
  recentVaults: string[]
  onPickVault: () => void
  onOpenVaultSwitcher: () => void
  onOpenRecentVault: (vaultPath: string) => void
  onCreateFirstNote: () => void
}

export function EmptyState({
  language,
  hasVault,
  recentVaults,
  onPickVault,
  onOpenVaultSwitcher,
  onOpenRecentVault,
  onCreateFirstNote
}: EmptyStateProps) {
  const t = getMessages(language).emptyState
  return (
    <div className="empty-state">
      <div className="empty-card">
        <h2 className="empty-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <BrandIcon size={28} />
          <span>{hasVault ? t.hasVaultTitle : t.noVaultTitle}</span>
        </h2>
        <p className="empty-desc">
          {hasVault ? t.hasVaultDesc : t.noVaultDesc}
        </p>

        <div className="empty-actions">
          {hasVault ? (
            <>
              <button type="button" className="btn-primary" onClick={onCreateFirstNote}>
                <FilePlus size={15} />
                <span>{t.newNote}</span>
              </button>
              <button type="button" className="btn-secondary" onClick={onOpenVaultSwitcher}>
                <FolderOpen size={15} />
                <span>{t.switchVault}</span>
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn-primary" onClick={onPickVault}>
                <FolderOpen size={15} />
                <span>{t.openVault}</span>
              </button>
              <button type="button" className="btn-secondary" onClick={onOpenVaultSwitcher}>
                <FolderPlus size={15} />
                <span>{t.createVault}</span>
              </button>
            </>
          )}
        </div>

        {!hasVault && recentVaults.length > 0 && (
          <div className="recent-vaults">
            <div className="recent-vaults-title">{t.recentVaults}</div>
            {recentVaults.map((v) => (
              <button
                key={v}
                type="button"
                className="recent-vault-btn"
                title={v}
                onClick={() => onOpenRecentVault(v)}
              >
                {v}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
