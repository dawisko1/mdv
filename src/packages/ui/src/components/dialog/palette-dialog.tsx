import * as Dialog from '@radix-ui/react-dialog'
import { useEffect, useState, type KeyboardEvent, type ReactElement } from 'react'
import styles from './palette-dialog.module.css'

/**
 * One row of the palette.
 */
export interface PaletteOption {
  /** Identifier returned on selection. */
  readonly id: string
  /** Label shown on the row. */
  readonly title: string
  /** The group the row belongs to. */
  readonly category?: string
  /** Key chord shown right-aligned. */
  readonly shortcut?: string
}

/**
 * Props of {@link PaletteDialog}.
 */
export interface PaletteDialogProps {
  /** True while the palette is visible. */
  readonly open: boolean
  /** Called when the palette should close. */
  readonly onClose: () => void
  /** Called with the query typed by the user. */
  readonly onQueryChange: (query: string) => void
  /** Called with the identifier of the chosen row. */
  readonly onChoose: (id: string) => void
  /** Rows to display, already filtered. */
  readonly options: readonly PaletteOption[]
  /** Text shown in the empty input. */
  readonly placeholder?: string
}

/**
 * Modal command palette with keyboard navigation.
 *
 * @param props - Palette props.
 * @returns The rendered palette.
 */
export function PaletteDialog({
  open,
  onClose,
  onQueryChange,
  onChoose,
  options,
  placeholder = 'Type a command…',
}: PaletteDialogProps): ReactElement {
  const [query, setQuery] = useState('')
  const [highlighted, setHighlighted] = useState(0)

  useEffect(() => {
    if (open) {
      setQuery('')
      setHighlighted(0)
      onQueryChange('')
    }
  }, [open, onQueryChange])

  const move = (delta: number): void => {
    setHighlighted((current) => {
      const count = Math.max(1, options.length)
      return (current + delta + count) % count
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      move(1)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      move(-1)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const chosen = options[highlighted]
      if (chosen) {
        onChoose(chosen.id)
      }
    }
  }

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className={styles.overlay} />
        <Dialog.Content className={styles.content} aria-label="Command palette">
          <Dialog.Title style={{ display: 'none' }}>Command palette</Dialog.Title>
          <input
            autoFocus
            className={styles.input}
            value={query}
            placeholder={placeholder}
            aria-label="Command"
            onChange={(event) => {
              setQuery(event.target.value)
              setHighlighted(0)
              onQueryChange(event.target.value)
            }}
            onKeyDown={onKeyDown}
          />
          {options.length === 0 ? (
            <p className={styles.empty}>No matching command</p>
          ) : (
            <ul className={styles.list} role="listbox">
              {options.map((option, index) => (
                <li
                  key={option.id}
                  role="option"
                  aria-selected={index === highlighted}
                  className={styles.item}
                  onMouseEnter={() => setHighlighted(index)}
                  onClick={() => onChoose(option.id)}
                >
                  {option.category ? (
                    <span className={styles.category}>{option.category}</span>
                  ) : null}
                  <span>{option.title}</span>
                  {option.shortcut ? (
                    <kbd className={styles.shortcut}>{option.shortcut}</kbd>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
