import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Hash } from './Icons'
import type { NoteMeta, TagTreeNode, UILanguage } from '@shared/types'
import { getMessages } from '@renderer/i18n'

interface TagPaneProps {
  language: UILanguage
  tagTree: TagTreeNode[]
  notes: Record<string, NoteMeta>
  selectedTag: string | null
  onSelectTag: (tag: string | null) => void
  onOpenNote: (relPath: string) => void
}

function filterTagNodes(nodes: TagTreeNode[], query: string): TagTreeNode[] {
  if (!query) return nodes
  const q = query.toLowerCase()
  const out: TagTreeNode[] = []
  for (const node of nodes) {
    const filteredChildren = filterTagNodes(node.children, query)
    if (node.fullTag.toLowerCase().includes(q) || filteredChildren.length > 0) {
      out.push({
        ...node,
        children: filteredChildren
      })
    }
  }
  return out
}

function findTagNode(nodes: TagTreeNode[], fullTag: string): TagTreeNode | null {
  const lower = fullTag.toLowerCase()
  for (const node of nodes) {
    if (node.fullTag.toLowerCase() === lower) return node
    const found = findTagNode(node.children, fullTag)
    if (found) return found
  }
  return null
}

export function TagPane({
  language,
  tagTree,
  notes,
  selectedTag,
  onSelectTag,
  onOpenNote
}: TagPaneProps) {
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set())
  const t = getMessages(language).tagPane

  const visibleTree = useMemo(
    () => filterTagNodes(tagTree, query.trim()),
    [tagTree, query]
  )

  const selectedNode = useMemo(
    () => (selectedTag ? findTagNode(tagTree, selectedTag) : null),
    [tagTree, selectedTag]
  )

  const toggleExpand = (fullTag: string): void => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(fullTag)) next.delete(fullTag)
      else next.add(fullTag)
      return next
    })
  }

  const renderNodes = (nodes: TagTreeNode[], depth: number) =>
    nodes.map((node) => {
      const hasChildren = node.children.length > 0
      const isExpanded = query.trim().length > 0 || expanded.has(node.fullTag)
      const isSelected = selectedTag?.toLowerCase() === node.fullTag.toLowerCase()

      return (
        <div key={node.fullTag}>
          <div
            className={`tag-row${isSelected ? ' is-selected' : ''}`}
            style={{ paddingLeft: `${8 + depth * 16}px` }}
            onClick={() => onSelectTag(isSelected ? null : node.fullTag)}
          >
            <span
              className="tree-chevron"
              onClick={(e) => {
                if (!hasChildren) return
                e.stopPropagation()
                toggleExpand(node.fullTag)
              }}
            >
              {hasChildren ? (
                isExpanded ? (
                  <ChevronDown size={13} />
                ) : (
                  <ChevronRight size={13} />
                )
              ) : null}
            </span>
            <Hash size={13} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span className="tree-label">{node.name}</span>
            <span className="tag-count-badge">{node.count}</span>
          </div>
          {hasChildren && isExpanded && renderNodes(node.children, depth + 1)}
        </div>
      )
    })

  return (
    <div className="tag-pane">
      <div className="tag-search-box">
        <input
          type="text"
          className="tag-search-input"
          placeholder={t.filterPlaceholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="tag-tree-scroll">
        {visibleTree.length === 0 ? (
          <div className="tree-empty-hint">
            {tagTree.length === 0 ? t.emptyVault : t.noMatch}
          </div>
        ) : (
          renderNodes(visibleTree, 0)
        )}
      </div>

      {selectedNode && (
        <div className="tag-matches-section">
          <div className="tag-matches-header">
            <span>#{selectedNode.fullTag}</span>
            <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>
              {t.noteCount(selectedNode.notes.length)}
            </span>
          </div>
          <div className="tag-matches-list">
            {selectedNode.notes.map((relPath) => {
              const meta = notes[relPath]
              return (
                <button
                  key={relPath}
                  type="button"
                  className="tag-match-note"
                  onClick={() => onOpenNote(relPath)}
                >
                  <span className="tag-match-title">{meta?.stem ?? relPath}</span>
                  <span className="tag-match-path">{relPath}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
