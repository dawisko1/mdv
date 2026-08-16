import type { HTMLAttributes, MouseEvent, ReactElement, ReactNode } from 'react'
import styles from './tab-bar.module.css'

/**
 * One entry of a {@link TabBar}.
 */
export interface TabItem {
  /** Identifier unique within the bar. */
  readonly id: string
  /** Label shown on the tab. */
  readonly title: string
  /** True to mark the tab as holding unsaved changes. */
  readonly dirty?: boolean
  /** Tooltip, usually the full path. */
  readonly hint?: string
}

/**
 * Props of {@link TabBar}.
 */
export interface TabBarProps {
  /** Tabs in display order. */
  readonly items: readonly TabItem[]
  /** Tab currently shown. */
  readonly activeId: string | null
  /** Called with the identifier of the tab the user selected. */
  readonly onSelect: (id: string) => void
  /** Called with the identifier of the tab, the user closed. */
  readonly onClose: (id: string) => void
  /** Controls that act on the active tab. */
  readonly actions?: ReactNode
  /**
   * Controls that act on the panel itself.
   *
   * Kept apart from {@link TabBarProps.actions} because they apply whatever
   * the panel is showing — splitting works the same whether the tab holds a
   * document or a view.
   */
  readonly panelActions?: ReactNode
  /**
   * Extra DOM attributes applied to one tab, built by the host.
   *
   * This is how a tab becomes draggable without this package learning what a
   * document, a panel, or a workspace is: the host supplies `draggable` and the
   * handlers, the bar only spreads them.
   */
  readonly tabProps?: (item: TabItem) => HTMLAttributes<HTMLElement> & { draggable?: boolean }
}

/**
 * Horizontal strip of document tabs.
 *
 * @param props - Tab bar props.
 * @returns The rendered bar.
 */
export function TabBar({
  items,
  activeId,
  onSelect,
  onClose,
  actions,
  panelActions,
  tabProps,
}: TabBarProps): ReactElement {
  const close = (event: MouseEvent<HTMLElement>, id: string): void => {
    event.stopPropagation()
    onClose(id)
  }

  return (
    <div className={styles.bar} role="tablist">
      {items.map((item) => (
        <div
          key={item.id}
          role="tab"
          tabIndex={0}
          aria-selected={item.id === activeId}
          title={item.hint ?? item.title}
          className={styles.tab}
          onClick={() => onSelect(item.id)}
          onKeyDown={(event) => event.key === 'Enter' && onSelect(item.id)}
          onAuxClick={(event) => event.button === 1 && close(event, item.id)}
          {...tabProps?.(item)}
        >
          <span className={styles.label}>{item.title}</span>
          {item.dirty ? <span className={styles.dot} aria-label="unsaved changes" /> : null}
          <span
            role="button"
            tabIndex={-1}
            aria-label={`Close ${item.title}`}
            className={styles.close}
            onClick={(event) => close(event, item.id)}
          >
            ×
          </span>
        </div>
      ))}
      {actions || panelActions ? (
        <div className={styles.actions}>
          {actions}
          {panelActions}
        </div>
      ) : null}
    </div>
  )
}
