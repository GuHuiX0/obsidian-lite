import type { UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'

interface ConfirmDialogProps {
  language: UILanguage
  title: string
  description: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  language,
  title,
  description,
  confirmLabel,
  danger = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  const t = getMessages(language).confirm
  return (
    <div
      className="modal-backdrop is-centered"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="confirm-dialog" role="dialog" aria-modal="true">
        <h3 className="confirm-title">{title}</h3>
        <p className="confirm-desc">{description}</p>
        <div className="confirm-actions">
          <button type="button" className="btn-small" onClick={onCancel}>
            {t.cancel}
          </button>
          <button
            type="button"
            className={`btn-small ${danger ? 'is-danger' : 'is-primary'}`}
            autoFocus
            onClick={onConfirm}
          >
            {confirmLabel ?? t.confirm}
          </button>
        </div>
      </div>
    </div>
  )
}
