import { useEffect, useRef } from 'react'
import { FolderOpen, FolderPlus, FilePlus, Pencil, Trash2 } from './Icons'

export interface ContextMenuTarget {
  x: number
  y: number
  kind: 'file' | 'folder' | 'root'
  relPath: string
}

interface ContextMenuProps {
  target: ContextMenuTarget
  onClose: () => void
  onNewNote: (parentRelDir: string) => void
  onNewFolder: (parentRelDir: string) => void
  onRename: (relPath: string) => void
  onDelete: (relPath: string) => void
  onReveal: (relPath: string) => void
}

export function ContextMenu({
  target,
  onClose,
  onNewNote,
  onNewFolder,
  onRename,
  onDelete,
  onReveal
}: ContextMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const onDown = (e: MouseEvent): void => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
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

  const parentForCreate =
    target.kind === 'folder'
      ? target.relPath
      : target.kind === 'file'
        ? target.relPath.includes('/')
          ? target.relPath.slice(0, target.relPath.lastIndexOf('/'))
          : ''
        : ''

  const clampedX = Math.min(target.x, window.innerWidth - 200)
  const clampedY = Math.min(target.y, window.innerHeight - 200)

  return (
    <div
      ref={menuRef}
      className="context-menu"
      style={{ left: clampedX, top: clampedY }}
      role="menu"
    >
      <button
        type="button"
        className="context-menu-item"
        onClick={() => {
          onClose()
          onNewNote(parentForCreate)
        }}
      >
        <FilePlus size={14} />
        <span>新建笔记</span>
      </button>

      <button
        type="button"
        className="context-menu-item"
        onClick={() => {
          onClose()
          onNewFolder(parentForCreate)
        }}
      >
        <FolderPlus size={14} />
        <span>新建文件夹</span>
      </button>

      {target.kind !== 'root' && (
        <>
          <div className="context-menu-sep" />
          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              onClose()
              onRename(target.relPath)
            }}
          >
            <Pencil size={14} />
            <span>重命名 (F2)</span>
          </button>

          <button
            type="button"
            className="context-menu-item"
            onClick={() => {
              onClose()
              onReveal(target.relPath)
            }}
          >
            <FolderOpen size={14} />
            <span>在文件资源管理器中显示</span>
          </button>

          <div className="context-menu-sep" />

          <button
            type="button"
            className="context-menu-item is-danger"
            onClick={() => {
              onClose()
              onDelete(target.relPath)
            }}
          >
            <Trash2 size={14} />
            <span>删除 (移至回收站)</span>
          </button>
        </>
      )}
    </div>
  )
}
