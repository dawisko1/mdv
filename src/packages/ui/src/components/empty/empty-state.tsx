import type { ReactElement, ReactNode } from 'react'
import styles from './empty-state.module.css'

/**
 * Props of {@link EmptyState}.
 */
export interface EmptyStateProps {
  /** Headline of the placeholder. */
  readonly title: string
  /** Sentence explaining what to do next. */
  readonly hint?: string
  /** Controls offered to the user. */
  readonly children?: ReactNode
}

/**
 * Placeholder shown by a panel that holds nothing yet.
 *
 * @param props - Empty state props.
 * @returns The rendered placeholder.
 */
export function EmptyState({ title, hint, children }: EmptyStateProps): ReactElement {
  return (
    <div className={styles.empty}>
      <p className={styles.title}>{title}</p>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      {children}
    </div>
  )
}
