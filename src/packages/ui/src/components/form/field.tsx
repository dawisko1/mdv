import clsx from 'clsx'
import { useId, type InputHTMLAttributes, type ReactElement } from 'react'
import styles from './field.module.css'

/**
 * Props of {@link Field}.
 */
export interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  /** Text shown above the control. */
  readonly label: string
  /** Guidance shown below the control. */
  readonly hint?: string
  /** Problem with the current value; also marks the control invalid. */
  readonly error?: string
}

/**
 * Labelled text input.
 *
 * The label is bound to the control and any problem is announced, so the form
 * is usable by keyboard and by a screen reader without the caller wiring
 * identifiers by hand.
 *
 * @param props - Field props.
 * @returns The rendered field.
 */
export function Field({ label, hint, error, className, ...rest }: FieldProps): ReactElement {
  const id = useId()
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={clsx(styles.input, error && styles.invalid, className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...rest}
      />
      {error ? (
        <span id={`${id}-error`} className={styles.error} role="alert">
          {error}
        </span>
      ) : hint ? (
        <span id={`${id}-hint`} className={styles.hint}>
          {hint}
        </span>
      ) : null}
    </div>
  )
}
