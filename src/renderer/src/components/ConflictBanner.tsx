interface ConflictBannerProps {
  relPath: string
  onKeepMine: () => void
  onReloadDisk: () => void
}

export function ConflictBanner({
  relPath,
  onKeepMine,
  onReloadDisk
}: ConflictBannerProps) {
  return (
    <div className="conflict-banner" role="alert">
      <span className="conflict-banner-msg">
        <strong>{relPath}</strong> 在外部已被修改，直接保存会覆盖磁盘内容。
      </span>
      <div className="conflict-banner-actions">
        <button type="button" className="btn-small" onClick={onReloadDisk}>
          重新加载磁盘版本
        </button>
        <button type="button" className="btn-small is-primary" onClick={onKeepMine}>
          覆盖为当前内容
        </button>
      </div>
    </div>
  )
}
