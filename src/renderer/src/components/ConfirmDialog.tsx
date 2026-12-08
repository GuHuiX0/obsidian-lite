interface ConfirmDialogProps {
  title: string
  description: string
  confirmLabel?: string
  danger?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  title,
  description,
  confirmLabel = '确认',
  danger = false,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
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
            取消
          </button>
          <button
            type="button"
            className={`btn-small ${danger ? 'is-danger' : 'is-primary'}`}
            autoFocus
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
