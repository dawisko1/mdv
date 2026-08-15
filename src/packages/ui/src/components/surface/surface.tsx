import clsx from 'clsx'
import type { HTMLAttributes, ReactElement } from 'react'
import styles from './surface.module.css'

/**
 * Props of {@link Surface}.
 */
export interface SurfaceProps extends HTMLAttributes<HTMLDivElement> {
  /** True to use the recessed background. */
  readonly sunken?: boolean
  /** True to draw a border and round the corners. */
  readonly bordered?: boolean
  /** True to let the content scroll inside the surface. */
  readonly scroll?: boolean
}

/**
 * Neutral panel background used by every region of the workbench.
 *
 * @param props - Surface props.
 * @returns The rendered surface.
 */
export function Surface({
  sunken = false,
  bordered = false,
  scroll = false,
  className,
  children,
  ...rest
}: SurfaceProps): ReactElement {
  return (
    <div
      className={clsx(
        styles.surface,
        sunken && styles.sunken,
        bordered && styles.bordered,
        scroll && styles.scroll,
        className,
      )}
      {...rest}
    >
      {children}
    </div>
  )
}
