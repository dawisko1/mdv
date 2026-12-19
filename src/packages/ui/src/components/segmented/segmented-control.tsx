import clsx from 'clsx'
import type { ReactElement } from 'react'
import styles from './segmented-control.module.css'

/**
 * One choice of a {@link SegmentedControl}.
 */
export interface SegmentedOption<T extends string> {
  /** Value reported when the choice is picked. */
  readonly value: T
  /** Text on the button. */
  readonly label: string
  /** Longer description, shown as the tooltip. */
  readonly hint?: string
}

/**
 * Props of {@link SegmentedControl}.
 */
export interface SegmentedControlProps<T extends string> {
  /** Accessible name of the group. */
  readonly label: string
  /** The choices, in display order. */
  readonly options: readonly SegmentedOption<T>[]
  /** The choice currently made. */
  readonly value: T
  /** Called with the choice picked. */
  readonly onChange: (value: T) => void
  /** Extra class for positioning. */
  readonly className?: string
}

/**
 * A row of mutually exclusive buttons, one of which is always on.
 *
 * @param props - Control props.
 * @returns The rendered group.
 */
export function SegmentedControl<T extends string>({
  label,
  options,
  value,
  onChange,
  className,
}: SegmentedControlProps<T>): ReactElement {
  return (
    <div role="radiogroup" aria-label={label} className={clsx(styles.group, className)}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={option.value === value}
          title={option.hint ?? option.label}
          className={clsx(styles.option, option.value === value && styles.selected)}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
