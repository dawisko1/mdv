import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useState, type FormEvent, type ReactElement } from 'react'
import { Button } from '../button/button'
import { Field } from '../form/field'
import styles from './prompt-dialog.module.css'

/**
 * Props of {@link PromptDialog}.
 */
export interface PromptDialogProps {
  /** True while the dialog is visible. */
  readonly open: boolean
  /** Heading of the dialog. */
  readonly title: string
  /** Label of the text field. */
  readonly label: string
  /** Value the field starts with. */
  readonly initialValue?: string
  /** Text on the confirming button. */
  readonly confirmLabel?: string
  /**
   * Problem with the value the user submitted, shown under the field. The
   * caller sets it after a rejected attempt, which is what lets the dialog stay
   * open with the text still in it.
   */
  readonly error?: string | null
  /** Called with the value when the user confirms. */
  readonly onConfirm: (value: string) => void
  /** Called when the dialog should close. */
  readonly onClose: () => void
}

/**
 * Modal asking the user for one line of text.
 *
 * Used wherever a name is needed — creating something, renaming something —
 * which is why it knows nothing about what the name is for.
 *
 * @param props - Dialog props.
 * @returns The rendered dialog.
 */
export function PromptDialog({
  open,
  title,
  label,
  initialValue = '',
  confirmLabel = 'Confirm',
  error = null,
  onConfirm,
  onClose,
}: PromptDialogProps): ReactElement {
  const [value, setValue] = useState(initialValue)

  useEffect(() => {
    if (open) {
      setValue(initialValue)
    }
  }, [open, initialValue])

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    onConfirm(value)
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.content} aria-label={title}>
          <Dialog.Title className={styles.title}>{title}</Dialog.Title>
          <form onSubmit={submit}>
            <Field
              autoFocus
              label={label}
              value={value}
              {...(error ? { error } : {})}
              onChange={(event) => setValue(event.target.value)}
              onFocus={(event) => event.target.select()}
            />
            <div className={styles.actions}>
              <Button type="button" variant="ghost" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit">{confirmLabel}</Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
