import clsx from 'clsx'
import type { HTMLAttributes, ReactElement, ReactNode } from 'react'
import styles from './toolbar.module.css'

/**
 * Props of {@link Toolbar}.
 */
export interface ToolbarProps extends HTMLAttributes<HTMLDivElement> {
  /** Label shown on the left of the bar. */
  readonly title?: string
  /** Controls aligned to the right. */
  readonly actions?: ReactNode
}

/**
 * Header strip of a panel, carrying a title and a few actions.
 *
 * @param props - Toolbar props.
 * @returns The rendered toolbar.
 */
export function Toolbar({
  title,
  actions,
  className,
  children,
  ...rest
}: ToolbarProps): ReactElement {
  return (
    <div className={clsx(styles.toolbar, className)} {...rest}>
      {title ? <span className={styles.title}>{title}</span> : null}
      {children}
      {actions}
    </div>
  )
}
