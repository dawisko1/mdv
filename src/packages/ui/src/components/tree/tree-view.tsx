import {
  useCallback,
  useState,
  type DragEvent,
  type HTMLAttributes,
  type ReactElement,
} from 'react'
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
  /** True to let the user drag the row somewhere else. */
  readonly draggable?: boolean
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
  /**
   * Called when the user starts dragging a row marked draggable.
   *
   * The component knows nothing of what a drag means; it forwards the event so
   * the consumer can describe the payload however its own layer requires.
   */
  readonly onItemDragStart?: (id: string, event: DragEvent<HTMLElement>) => void
  /**
   * Extra DOM attributes applied to one row, built by the host.
   *
   * This is how a row becomes a drop target or grows a context menu without
   * this package learning what a file, a folder or a workspace is: the host
   * supplies the handlers, the tree only spreads them.
   */
  readonly itemProps?: (item: TreeItem) => HTMLAttributes<HTMLElement>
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
  onItemDragStart,
  itemProps,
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
          {...(onItemDragStart ? { onDragStart: onItemDragStart } : {})}
          {...(itemProps ? { itemProps } : {})}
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
  readonly onDragStart?: (id: string, event: DragEvent<HTMLElement>) => void
  readonly itemProps?: (item: TreeItem) => HTMLAttributes<HTMLElement>
}

/** Renders one row and, when open, it's children. */
function TreeRow({
  item,
  depth,
  expanded,
  selectedId,
  onToggle,
  onSelect,
  onDragStart,
  itemProps,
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
        draggable={item.draggable === true}
        onDragStart={(event) => onDragStart?.(item.id, event)}
        {...itemProps?.(item)}
      >
        {branch ? (
          <button
            type="button"
            tabIndex={-1}
            aria-label={`${open ? 'Collapse' : 'Expand'} ${item.label}`}
            className={`${styles.twisty} ${open ? styles.open : ''}`}
            // Its own control, and the click stops here: the arrow used to be
            // decoration, so pressing it reached the row underneath and counted
            // as activating the node. In the outline that navigates away, which
            // left no way to open a node and read what was inside it.
            onClick={(event) => {
              event.stopPropagation()
              onToggle(item.id)
            }}
          >
            ▶
          </button>
        ) : (
          <span className={styles.twisty} />
        )}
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
              {...(onDragStart ? { onDragStart } : {})}
              {...(itemProps ? { itemProps } : {})}
            />
          ))
        : null}
    </>
  )
}
