import { useEffect, useMemo, useRef, useState } from 'react'
import { validateFileName } from '@shared/markdownParser'
import type { NoteMeta } from '@shared/types'

interface QuickSwitcherProps {
  notes: Record<string, NoteMeta>
  onClose: () => void
  onOpenNote: (relPath: string) => void
  onCreateNote: (name: string) => void
}

function fuzzyScore(text: string, query: string): number {
  const t = text.toLowerCase()
  const q = query.toLowerCase()
  if (!q) return 1
  if (t === q) return 100
  if (t.startsWith(q)) return 80
  if (t.includes(q)) return 50
  let qi = 0
  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) qi++
  }
  return qi === q.length ? 20 : 0
}

export function QuickSwitcher({
  notes,
  onClose,
  onOpenNote,
  onCreateNote
}: QuickSwitcherProps) {
  const [query, setQuery] = useState('')
  const [selectedIdx, setSelectedIdx] = useState(0)
  const inputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  const results = useMemo(() => {
    const q = query.trim()
    const list = Object.values(notes).map((meta) => {
      const stemScore = fuzzyScore(meta.stem, q)
      const pathScore = fuzzyScore(meta.relPath, q) * 0.8
      const aliasScore = meta.aliases.reduce(
        (max, a) => Math.max(max, fuzzyScore(a, q) * 0.9),
        0
      )
      return {
        meta,
        score: Math.max(stemScore, pathScore, aliasScore)
      }
    })

    const filtered = q ? list.filter((item) => item.score > 0) : list
    return filtered
      .sort((a, b) => b.score - a.score || a.meta.relPath.localeCompare(b.meta.relPath))
      .slice(0, 40)
  }, [notes, query])

  const trimmed = query.trim()
  const exactExists = results.some(
    (r) => r.meta.stem.toLowerCase() === trimmed.toLowerCase()
  )
  const canCreate = trimmed.length > 0 && !exactExists && validateFileName(trimmed).valid
  const totalCount = results.length + (canCreate ? 1 : 0)

  useEffect(() => {
    setSelectedIdx(0)
  }, [query])

  const handleSelect = (idx: number): void => {
    if (idx < results.length) {
      onClose()
      onOpenNote(results[idx].meta.relPath)
    } else if (canCreate) {
      onClose()
      onCreateNote(trimmed)
    }
  }

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="quick-switcher" role="dialog" aria-modal="true">
        <input
          ref={inputRef}
          type="text"
          className="quick-switcher-input"
          placeholder="搜索笔记名称、路径或 alias... (Enter 打开或新建)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              onClose()
            } else if (e.key === 'ArrowDown') {
              e.preventDefault()
              if (totalCount > 0) setSelectedIdx((prev) => (prev + 1) % totalCount)
            } else if (e.key === 'ArrowUp') {
              e.preventDefault()
              if (totalCount > 0) setSelectedIdx((prev) => (prev - 1 + totalCount) % totalCount)
            } else if (e.key === 'Enter') {
              e.preventDefault()
              if (totalCount > 0) handleSelect(selectedIdx)
            }
          }}
        />
        <div className="quick-switcher-list">
          {results.map((item, idx) => (
            <button
              key={item.meta.relPath}
              type="button"
              className={`quick-switcher-item${idx === selectedIdx ? ' is-selected' : ''}`}
              onClick={() => handleSelect(idx)}
            >
              <span className="quick-switcher-stem">{item.meta.stem}</span>
              <span className="quick-switcher-folder">
                {item.meta.folder || 'Vault root'}
              </span>
            </button>
          ))}
          {canCreate && (
            <button
              type="button"
              className={`quick-switcher-item${selectedIdx === results.length ? ' is-selected' : ''}`}
              onClick={() => handleSelect(results.length)}
            >
              <span className="quick-switcher-stem">创建笔记: {trimmed}.md</span>
              <span className="quick-switcher-folder">New note</span>
            </button>
          )}
          {totalCount === 0 && (
            <div className="tree-empty-hint">未找到匹配的笔记</div>
          )}
        </div>
      </div>
    </div>
  )
}
