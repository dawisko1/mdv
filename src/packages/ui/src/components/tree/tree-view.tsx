import { useCallback, useState, type ReactElement } from 'react'
import styles from './tree-view.module.css'

/**
 * Node of a {@link TreeView}.
 */
export interface TreeItem {
  /** Identifier unique within the tree. */
  readonly id: string
  /** Label shown on the row. */
  readonly label: string
  /** Secondary text shown right-aligned. */
  readonly detail?: string
  /** Children, empty for leaves. */
  readonly children?: readonly TreeItem[]
  /** True to render a twisty even before children are known. */
  readonly expandable?: boolean
}

/**
 * Props of {@link TreeView}.
 */
export interface TreeViewProps {
  /** Roots of the tree. */
  readonly items: readonly TreeItem[]
  /** Identifier of the selected row. */
  readonly selectedId?: string | null
  /** Called with the identifier of the row, the user activated. */
  readonly onSelect: (id: string) => void
  /** Identifiers expanded when the tree first renders. */
  readonly defaultExpanded?: readonly string[]
  /** Accessible name of the tree. */
  readonly label: string
}

/**
 * Generic disclosure tree, used for both the file tree and the outline.
 *
 * @param props - Tree props.
 * @returns The rendered tree.
 */
export function TreeView({
  items,
  selectedId = null,
  onSelect,
  defaultExpanded = [],
  label,
}: TreeViewProps): ReactElement {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set(defaultExpanded))

  const toggle = useCallback((id: string): void => {
    setExpanded((current) => {
      const next = new Set(current)
      if (!next.delete(id)) {
        next.add(id)
      }
      return next
    })
  }, [])

  return (
    <div className={styles.tree} role="tree" aria-label={label}>
      {items.map((item) => (
        <TreeRow
          key={item.id}
          item={item}
          depth={0}
          expanded={expanded}
          selectedId={selectedId}
          onToggle={toggle}
          onSelect={onSelect}
        />
      ))}
    </div>
  )
}

interface TreeRowProps {
  readonly item: TreeItem
  readonly depth: number
  readonly expanded: ReadonlySet<string>
  readonly selectedId: string | null
  readonly onToggle: (id: string) => void
  readonly onSelect: (id: string) => void
}

/** Renders one row and, when open, it's children. */
function TreeRow({
  item,
  depth,
  expanded,
  selectedId,
  onToggle,
  onSelect,
}: TreeRowProps): ReactElement {
  const children = item.children ?? []
  const branch = children.length > 0 || item.expandable === true
  const open = expanded.has(item.id)

  const activate = (): void => {
    if (branch) {
      onToggle(item.id)
    }
    onSelect(item.id)
  }

  return (
    <>
      <div
        role="treeitem"
        tabIndex={0}
        aria-selected={item.id === selectedId}
        aria-expanded={branch ? open : undefined}
        className={styles.row}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        onClick={activate}
        onKeyDown={(event) => event.key === 'Enter' && activate()}
      >
        <span className={`${styles.twisty} ${open ? styles.open : ''}`}>{branch ? '▶' : ''}</span>
        <span className={styles.label}>{item.label}</span>
        {item.detail ? <span className={styles.detail}>{item.detail}</span> : null}
      </div>
      {branch && open
        ? children.map((child) => (
            <TreeRow
              key={child.id}
              item={child}
              depth={depth + 1}
              expanded={expanded}
              selectedId={selectedId}
              onToggle={onToggle}
              onSelect={onSelect}
            />
          ))
        : null}
    </>
  )
}
