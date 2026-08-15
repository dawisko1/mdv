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
          <span className={item.tone && item.tone !== 'neutral' ? styles[item.tone] : undefined}>
            {item.label}
          </span>
        </span>
      ))}
    </div>
  )
}
