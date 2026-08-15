import clsx from 'clsx'
import type { ReactElement, ReactNode } from 'react'
import styles from './callout.module.css'

/**
 * How serious the message is.
 */
export type CalloutTone = 'info' | 'warning' | 'danger'

/**
 * Props of {@link Callout}.
 */
export interface CalloutProps {
  /** Seriousness of the message. */
  readonly tone?: CalloutTone
  /** Headline of the message. */
  readonly title: string
  /** Explanation shown under the headline. */
  readonly children?: ReactNode
  /**
   * Identifier the user can quote when reporting the problem — the trace the
   * server recorded it under.
   */
  readonly reference?: string
  /** Controls offered, such as a retry. */
  readonly actions?: ReactNode
}

/**
 * States something the user needs to know, without stopping the page.
 *
 * @param props - Callout props.
 * @returns The rendered message.
 */
export function Callout({
  tone = 'info',
  title,
  children,
  reference,
  actions,
}: CalloutProps): ReactElement {
  return (
    <div
      className={clsx(styles.callout, styles[tone])}
      role={tone === 'danger' ? 'alert' : 'status'}
    >
      <span className={styles.title}>{title}</span>
      {children ? <div className={styles.body}>{children}</div> : null}
      {reference ? <span className={styles.reference}>Reference: {reference}</span> : null}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  )
}
