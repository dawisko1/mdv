import type { ReactElement } from 'react'
import styles from './status-bar.module.css'

/**
 * One reading of the {@link StatusBar}.
 */
export interface StatusItem {
  /** Identifier unique within the bar. */
  readonly id: string
  /** Text shown. */
  readonly label: string
  /** Color applied to the reading. */
  readonly tone?: 'neutral' | 'warning' | 'error'
  /** Pushes this item and the following ones to the right. */
  readonly alignEnd?: boolean
  /**
   * The longer version, revealed on hover.
   *
   * A status bar has room for a number and no room for what it means. The
   * summary is what fits; this is what someone wants the moment they wonder.
   */
  readonly title?: string
  /**
   * What choosing the reading does, when it leads somewhere.
   *
   * A count of errors is a question — *which* errors — and a reading that
   * answers it is worth more than one that states it. Readings without one
   * stay plain text, so nothing looks clickable that is not.
   */
  readonly onSelect?: () => void
}

/**
 * Props of {@link StatusBar}.
 */
export interface StatusBarProps {
  /** Readings in display order. */
  readonly items: readonly StatusItem[]
}

/**
 * Thin strip of readings at the bottom of the window.
 *
 * @param props - Status bar props.
 * @returns The rendered bar.
 */
export function StatusBar({ items }: StatusBarProps): ReactElement {
  return (
    <div className={styles.bar} role="status">
      {items.map((item) => (
        <span key={item.id} className={styles.item}>
          {item.alignEnd ? <span className={styles.spacer} /> : null}
          <Reading item={item} />
        </span>
      ))}
    </div>
  )
}

/** One reading, as a button when it leads somewhere and as text when it does not. */
function Reading({ item }: { readonly item: StatusItem }): ReactElement {
  const tone = item.tone && item.tone !== 'neutral' ? styles[item.tone] : undefined
  if (!item.onSelect) {
    return (
      <span className={tone} {...(item.title ? { title: item.title } : {})}>
        {item.label}
      </span>
    )
  }
  return (
    <button
      type="button"
      className={[styles.action, tone].filter(Boolean).join(' ')}
      onClick={item.onSelect}
      {...(item.title ? { title: item.title } : {})}
    >
      {item.label}
    </button>
  )
}
