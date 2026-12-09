import { useEffect, useMemo, useRef, useState } from 'react'
import { BrandIcon, FolderOpen, FolderPlus, X } from './Icons'
import { validateFileName } from '@shared/markdownParser'
import type { OpenVaultResult, UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'

interface VaultSwitcherModalProps {
  language: UILanguage
  currentVaultPath: string | null
  recentVaults: string[]
  onClose: () => void
  onOpenVault: (vaultPath: string) => Promise<boolean>
  onPickAndOpenVault: () => Promise<boolean>
  onCreateVault: (parentDir: string, name: string) => Promise<OpenVaultResult>
  onRemoveRecentVault: (vaultPath: string) => Promise<void>
}

function getParentDirectory(vaultPath: string | null): string {
  if (!vaultPath) return ''
  const trimmed = vaultPath.replace(/[\\/]+$/, '')
  const sepIdx = Math.max(trimmed.lastIndexOf('\\'), trimmed.lastIndexOf('/'))
  if (sepIdx <= 0) return ''
  const parent = trimmed.slice(0, sepIdx)
  // Preserve Windows drive root trailing slash e.g. `D:\`
  return /^[A-Za-z]:$/.test(parent) ? `${parent}\\` : parent
}

function getVaultBaseName(vaultPath: string): string {
  const parts = vaultPath.split(/[\\/]/).filter(Boolean)
  return parts[parts.length - 1] ?? vaultPath
}

export function VaultSwitcherModal({
  language,
  currentVaultPath,
  recentVaults,
  onClose,
  onOpenVault,
  onPickAndOpenVault,
  onCreateVault,
  onRemoveRecentVault
}: VaultSwitcherModalProps) {
  const t = getMessages(language).vaultSwitcher
  const [vaultName, setVaultName] = useState('')
  const [parentDir, setParentDir] = useState(() =>
    getParentDirectory(currentVaultPath ?? recentVaults[0] ?? null)
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const nameInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  const previewPath = useMemo(() => {
    const cleanName = vaultName.trim()
    if (!parentDir && !cleanName) return ''
    if (!parentDir) return cleanName
    const sep = parentDir.includes('\\') || !parentDir.includes('/') ? '\\' : '/'
    const base = parentDir.endsWith('\\') || parentDir.endsWith('/') ? parentDir : `${parentDir}${sep}`
    return cleanName ? `${base}${cleanName}` : base
  }, [parentDir, vaultName])

  const handleBrowseParent = async (): Promise<void> => {
    const picked = await window.vaultApi.pickVaultFolder()
    if (picked) {
      setParentDir(picked)
      setFormError(null)
    }
  }

  const handleCreate = async (): Promise<void> => {
    const trimmed = vaultName.trim()
    const check = validateFileName(trimmed, language)
    if (!check.valid) {
      setFormError(check.error ?? t.invalidVaultName)
      nameInputRef.current?.focus()
      return
    }
    if (!parentDir.trim()) {
      setFormError(t.missingLocation)
      return
    }

    setSubmitting(true)
    setFormError(null)
    try {
      const res = await onCreateVault(parentDir, trimmed)
      if (!res.ok) {
        setFormError(res.error ?? t.invalidVaultName)
        return
      }
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="modal-backdrop is-centered"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="vault-switcher-modal" role="dialog" aria-modal="true">
        <div className="vault-switcher-header">
          <h2 className="vault-switcher-title" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <BrandIcon size={16} />
            <span>{t.title}</span>
          </h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </div>

        <div className="vault-switcher-body">
          <section className="vault-switcher-recent">
            <div className="vault-switcher-section-label">{t.recentTitle}</div>
            <div className="vault-switcher-list">
              {recentVaults.length === 0 ? (
                <div className="vault-switcher-empty">{t.noRecent}</div>
              ) : (
                recentVaults.map((vPath) => {
                  const isCurrent =
                    Boolean(currentVaultPath) &&
                    currentVaultPath!.toLowerCase() === vPath.toLowerCase()
                  return (
                    <div
                      key={vPath}
                      className={`vault-recent-item${isCurrent ? ' is-current' : ''}`}
                    >
                      <button
                        type="button"
                        className="vault-recent-open-btn"
                        onClick={() => {
                          if (isCurrent) {
                            onClose()
                            return
                          }
                          void onOpenVault(vPath).then((ok) => {
                            if (ok) onClose()
                          })
                        }}
                      >
                        <div className="vault-recent-top">
                          <span className="vault-recent-name">{getVaultBaseName(vPath)}</span>
                          {isCurrent && (
                            <span className="vault-current-badge">{t.currentBadge}</span>
                          )}
                        </div>
                        <div className="vault-recent-path" title={vPath}>
                          {vPath}
                        </div>
                      </button>

                      <button
                        type="button"
                        className="icon-btn vault-recent-remove"
                        title={t.removeRecent}
                        onClick={() => void onRemoveRecentVault(vPath)}
                      >
                        <X size={13} />
                      </button>
                    </div>
                  )
                })
              )}
            </div>
          </section>

          <section className="vault-switcher-actions">
            <div className="vault-action-card">
              <div className="vault-action-head">
                <div className="vault-action-title">{t.openSectionTitle}</div>
                <div className="vault-action-desc">{t.openSectionDesc}</div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  void onPickAndOpenVault().then((ok) => {
                    if (ok) onClose()
                  })
                }}
              >
                <FolderOpen size={14} />
                <span>{t.openBtn}</span>
              </button>
            </div>

            <div className="vault-action-card is-create">
              <div className="vault-action-head">
                <div className="vault-action-title">{t.createSectionTitle}</div>
                <div className="vault-action-desc">{t.createSectionDesc}</div>
              </div>

              <label className="vault-field">
                <span className="vault-field-label">{t.vaultNameLabel}</span>
                <input
                  ref={nameInputRef}
                  type="text"
                  className="vault-field-input"
                  placeholder={t.vaultNamePlaceholder}
                  value={vaultName}
                  onChange={(e) => {
                    setVaultName(e.target.value)
                    setFormError(null)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleCreate()
                    }
                  }}
                />
              </label>

              <div className="vault-field">
                <span className="vault-field-label">{t.locationLabel}</span>
                <div className="vault-location-row">
                  <input
                    type="text"
                    className="vault-field-input"
                    readOnly
                    placeholder={t.locationPlaceholder}
                    value={parentDir}
                    title={parentDir}
                  />
                  <button
                    type="button"
                    className="btn-small"
                    onClick={() => void handleBrowseParent()}
                  >
                    {t.browseBtn}
                  </button>
                </div>
              </div>

              {previewPath && (
                <div className="vault-path-preview" title={previewPath}>
                  {t.previewPrefix}
                  {previewPath}
                </div>
              )}

              {formError && <div className="vault-form-error">{formError}</div>}

              <div className="vault-create-footer">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={submitting}
                  onClick={() => void handleCreate()}
                >
                  <FolderPlus size={14} />
                  <span>{submitting ? t.creatingBtn : t.createBtn}</span>
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}
