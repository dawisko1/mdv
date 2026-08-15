import clsx from 'clsx'
import type { ButtonHTMLAttributes, ReactElement, ReactNode } from 'react'
import styles from './button.module.css'

/**
 * Visual weight of a button.
 */
export type ButtonVariant = 'ghost' | 'primary' | 'outline' | 'danger'

/**
 * Props of {@link Button}.
 */
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Visual weight, ghost by default. */
  readonly variant?: ButtonVariant
  /** True to stretch the button across its container. */
  readonly block?: boolean
  /** Glyph rendered before the label. */
  readonly icon?: ReactNode
}

/**
 * Text button.
 *
 * @param props - Button props.
 * @returns The rendered button.
 */
export function Button({
  variant = 'ghost',
  block = false,
  icon,
  children,
  className,
  type = 'button',
  ...rest
}: ButtonProps): ReactElement {
  return (
    <button
      type={type}
      className={clsx(
        styles.button,
        variant !== 'ghost' && styles[variant],
        block && styles.block,
        className,
      )}
      {...rest}
    >
      {icon}
      {children}
    </button>
  )
}
