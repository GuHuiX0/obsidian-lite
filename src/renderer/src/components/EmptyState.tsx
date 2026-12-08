import { FilePlus, FolderOpen } from './Icons'

interface EmptyStateProps {
  hasVault: boolean
  recentVaults: string[]
  onPickVault: () => void
  onOpenRecentVault: (vaultPath: string) => void
  onCreateFirstNote: () => void
}

export function EmptyState({
  hasVault,
  recentVaults,
  onPickVault,
  onOpenRecentVault,
  onCreateFirstNote
}: EmptyStateProps) {
  return (
    <div className="empty-state">
      <div className="empty-card">
        <h2 className="empty-title">
          {hasVault ? '选择或新建一篇笔记' : '打开你的本地 Vault'}
        </h2>
        <p className="empty-desc">
          {hasVault
            ? '从左侧文件树选择 .md 笔记，或使用 Ctrl+O 快速跳转、新建笔记。'
            : '所有笔记均以标准 .md 文件保存在本地磁盘，无数据库、无云同步、开箱即写。'}
        </p>

        <div className="empty-actions">
          {hasVault ? (
            <button type="button" className="btn-primary" onClick={onCreateFirstNote}>
              <FilePlus size={15} />
              <span>新建笔记</span>
            </button>
          ) : (
            <button type="button" className="btn-primary" onClick={onPickVault}>
              <FolderOpen size={15} />
              <span>选择本地 Vault 文件夹</span>
            </button>
          )}
          {hasVault && (
            <button type="button" className="btn-secondary" onClick={onPickVault}>
              <FolderOpen size={15} />
              <span>切换 Vault</span>
            </button>
          )}
        </div>

        {!hasVault && recentVaults.length > 0 && (
          <div className="recent-vaults">
            <div className="recent-vaults-title">最近打开的 Vault</div>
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
