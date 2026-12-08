import { useState } from 'react'
import { ChevronDown, ChevronRight, Link2 } from './Icons'
import type { BacklinkItem } from '@shared/types'

interface BacklinksPanelProps {
  backlinks: BacklinkItem[]
  onOpenBacklink: (relPath: string, line: number) => void
}

export function BacklinksPanel({ backlinks, onOpenBacklink }: BacklinksPanelProps) {
  const [expanded, setExpanded] = useState(false)

  return (
    <section className="backlinks-panel">
      <button
        type="button"
        className="backlinks-header"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        <Link2 size={13} />
        <span>Linked mentions ({backlinks.length})</span>
      </button>

      {expanded && (
        <div className="backlinks-list">
          {backlinks.length === 0 ? (
            <div style={{ padding: '6px 8px', fontSize: 12, color: 'var(--text-muted)' }}>
              暂无其他笔记引用当前页面
            </div>
          ) : (
            backlinks.map((item, idx) => (
              <button
                key={`${item.sourceRelPath}-${item.line}-${idx}`}
                type="button"
                className="backlink-item"
                onClick={() => onOpenBacklink(item.sourceRelPath, item.line)}
              >
                <span className="backlink-source">
                  <span>{item.sourceStem}</span>
                  <span className="backlink-line">Line {item.line}</span>
                </span>
                <span className="backlink-snippet">{item.snippet}</span>
              </button>
            ))
          )}
        </div>
      )}
    </section>
  )
}
