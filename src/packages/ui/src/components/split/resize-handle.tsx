import { useCallback, type ReactElement } from 'react'
import styles from './resize-handle.module.css'

/**
 * Props of {@link ResizeHandle}.
 */
export interface ResizeHandleProps {
  /** Accessible name of what is being resized. */
  readonly label: string
  /** Current size in pixels, reported to assistive technology. */
  readonly size: number
  /** Smallest size the handle will report. */
  readonly min: number
  /** Largest size the handle will report. */
  readonly max: number
  /**
   * Which side of the handle the resized element sits on.
   *
   * Dragging right grows a `before` element and shrinks an `after` one.
   */
  readonly side?: 'before' | 'after'
  /** Called with each new size while dragging, and once on a keypress. */
  readonly onResize: (size: number) => void
}

/** How far one arrow key moves the handle. */
const STEP = 16

/**
 * A draggable divider between two regions.
 *
 * Sizes in pixels rather than fractions, because the things it separates are
 * usually a fixed-width rail and whatever is left. Keyboard operable for the
 * same reason every other control here is: a pointer is not the only way in.
 *
 * @param props - Handle props.
 * @returns The rendered handle.
 */
export function ResizeHandle({
  label,
  size,
  min,
  max,
  side = 'before',
  onResize,
}: ResizeHandleProps): ReactElement {
  const startDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>): void => {
      event.preventDefault()
      const origin = event.clientX
      const initial = size
      const direction = side === 'before' ? 1 : -1

      const onMove = (moved: PointerEvent): void => {
        onResize(initial + (moved.clientX - origin) * direction)
      }
      const onUp = (): void => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
      }
      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    },
    [onResize, side, size],
  )

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={size}
      aria-valuemin={min}
      aria-valuemax={max}
      tabIndex={0}
      className={styles.handle}
      onPointerDown={startDrag}
      onKeyDown={(event) => {
        const step = event.key === 'ArrowLeft' ? -STEP : event.key === 'ArrowRight' ? STEP : 0
        if (step !== 0) {
          event.preventDefault()
          onResize(size + step * (side === 'before' ? 1 : -1))
        }
      }}
    />
  )
}
