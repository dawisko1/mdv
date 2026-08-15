import clsx from 'clsx'
import type { ButtonHTMLAttributes, ReactElement } from 'react'
import styles from './icon-button.module.css'

/**
 * Props of {@link IconButton}.
 */
export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Accessible name; icon buttons carry no visible label. */
  readonly label: string
  /** True when the button represents an engaged state. */
  readonly active?: boolean
}

/**
 * Square button carrying a glyph instead of a label.
 *
 * @param props - Icon button props.
 * @returns The rendered button.
 */
export function IconButton({
  label,
  active = false,
  children,
  className,
  type = 'button',
  ...rest
}: IconButtonProps): ReactElement {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={clsx(styles.iconButton, active && styles.active, className)}
      {...rest}
    >
      {children}
    </button>
  )
}
