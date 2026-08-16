import { useEffect, useRef, type ReactElement } from 'react'
import styles from './context-menu.module.css'

/**
 * One entry of a {@link ContextMenu}.
 */
export interface ContextMenuItem {
  /** Identifier returned on selection. */
  readonly id: string
  /** Label shown on the row. */
  readonly label: string
  /** True to render the entry as destructive. */
  readonly danger?: boolean
  /** True to show the entry but refuse it. */
  readonly disabled?: boolean
}

/**
 * Props of {@link ContextMenu}.
 */
export interface ContextMenuProps {
  /** Where the menu opens, in client coordinates. */
  readonly at: { readonly x: number; readonly y: number }
  /** Entries to show. */
  readonly items: readonly ContextMenuItem[]
  /** Called with the identifier of the chosen entry. */
  readonly onChoose: (id: string) => void
  /** Called when the menu should close without a choice. */
  readonly onClose: () => void
  /** Accessible name of the menu. */
  readonly label: string
}

/**
 * Small menu anchored to a point.
 *
 * Dismisses on Escape, on a click elsewhere, and on any scroll — a menu still
 * floating over content that has moved is worse than no menu.
 *
 * @param props - Menu props.
 * @returns The rendered menu.
 */
export function ContextMenu({
  at,
  items,
  onChoose,
  onClose,
  label,
}: ContextMenuProps): ReactElement {
  const host = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const dismiss = (event: Event): void => {
      if (!host.current?.contains(event.target as Node | null)) {
        onClose()
      }
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }
    document.addEventListener('mousedown', dismiss)
    document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onClose, true)
    return () => {
      document.removeEventListener('mousedown', dismiss)
      document.removeEventListener('keydown', onKey)
      window.removeEventListener('scroll', onClose, true)
    }
  }, [onClose])

  return (
    <div
      ref={host}
      role="menu"
      aria-label={label}
      className={styles.menu}
      style={{ left: `${at.x}px`, top: `${at.y}px` }}
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          role="menuitem"
          disabled={item.disabled === true}
          className={`${styles.item} ${item.danger ? styles.danger : ''}`}
          onClick={() => onChoose(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
