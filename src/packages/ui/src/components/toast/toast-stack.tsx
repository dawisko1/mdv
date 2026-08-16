import clsx from 'clsx'
import type { ReactElement } from 'react'
import styles from './toast-stack.module.css'

/**
 * How serious a toast is.
 */
export type ToastTone = 'info' | 'success' | 'warning' | 'danger'

/**
 * Corner of the viewport the stack sits in.
 */
export type ToastEdge =
  'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right'

/**
 * One message in the stack.
 */
export interface ToastItem {
  /** Identifier returned on dismissal. */
  readonly id: string
  /** Headline of the message. */
  readonly title: string
  /** Explanation shown under the headline. */
  readonly detail?: string
  /** Seriousness of the message. */
  readonly tone?: ToastTone
  /** Identifier of the component that raised it, shown small. */
  readonly code?: string
}

/**
 * Props of {@link ToastStack}.
 */
export interface ToastStackProps {
  /** Messages to show, oldest first. */
  readonly items: readonly ToastItem[]
  /** Corner the stack sits in. */
  readonly edge?: ToastEdge
  /** Called with the identifier of a message the user dismissed. */
  readonly onDismiss: (id: string) => void
  /** Accessible name of the region. */
  readonly label?: string
}

/**
 * Stack of transient messages in a corner of the viewport.
 *
 * Presentational on purpose: it takes items and an edge and knows nothing
 * about what raised them, so the same component serves a desktop window and a
 * browser tab.
 *
 * @param props - Stack props.
 * @returns The rendered stack, empty when there is nothing to say.
 */
export function ToastStack({
  items,
  edge = 'bottom-right',
  onDismiss,
  label = 'Notifications',
}: ToastStackProps): ReactElement | null {
  if (items.length === 0) {
    return null
  }

  return (
    <div className={clsx(styles.stack, styles[edgeClass(edge)])} aria-label={label} role="region">
      {items.map((item) => (
        <div
          key={item.id}
          className={clsx(styles.toast, styles[item.tone ?? 'info'])}
          // A failure interrupts; anything lighter waits its turn.
          role={item.tone === 'danger' ? 'alert' : 'status'}
        >
          <div className={styles.body}>
            <span className={styles.title}>{item.title}</span>
            {item.detail ? <span className={styles.detail}>{item.detail}</span> : null}
            {item.code ? <span className={styles.code}>{item.code}</span> : null}
          </div>
          <button
            type="button"
            className={styles.close}
            aria-label={`Dismiss ${item.title}`}
            onClick={() => onDismiss(item.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  )
}

/** Maps an edge onto its class name. */
function edgeClass(edge: ToastEdge): string {
  return edge.replace(/-/g, '')
}
