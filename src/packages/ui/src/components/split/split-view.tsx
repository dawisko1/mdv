import { Fragment, useCallback, useRef, useState, type ReactElement, type ReactNode } from 'react'
import styles from './split-view.module.css'

/**
 * Props of {@link SplitView}.
 */
export interface SplitViewProps {
  /** Direction the panes are laid out in. */
  readonly direction: 'row' | 'column'
  /** Relative size of each pane, summing to one. */
  readonly sizes: readonly number[]
  /** Panes, one per size. */
  readonly children: readonly ReactNode[]
  /** Called with the new sizes once a handle is released. */
  readonly onResize?: (sizes: readonly number[]) => void
}

/**
 * Resizable split container.
 *
 * @param props - Split props.
 * @returns The rendered split.
 */
export function SplitView({ direction, sizes, children, onResize }: SplitViewProps): ReactElement {
  const container = useRef<HTMLDivElement>(null)
  const [live, setLive] = useState<readonly number[] | null>(null)
  const current = live ?? sizes

  const startDrag = useCallback(
    (index: number): void => {
      const element = container.current
      if (!element) {
        return
      }
      const total = direction === 'row' ? element.clientWidth : element.clientHeight
      const origin = element.getBoundingClientRect()

      const onMove = (event: PointerEvent): void => {
        const position =
          direction === 'row' ? event.clientX - origin.left : event.clientY - origin.top
        setLive(redistribute(sizes, index, position / Math.max(1, total)))
      }

      const onUp = (): void => {
        window.removeEventListener('pointermove', onMove)
        window.removeEventListener('pointerup', onUp)
        setLive((finalSizes) => {
          if (finalSizes) {
            onResize?.(finalSizes)
          }
          return null
        })
      }

      window.addEventListener('pointermove', onMove)
      window.addEventListener('pointerup', onUp)
    },
    [direction, sizes, onResize],
  )

  return (
    <div ref={container} className={`${styles.split} ${styles[direction]}`}>
      {children.map((child, index) => (
        <Fragment key={index}>
          <div className={styles.pane} style={{ flex: `${current[index] ?? 0.5} 1 0` }}>
            {child}
          </div>
          {index < children.length - 1 ? (
            <div
              role="separator"
              aria-orientation={direction === 'row' ? 'vertical' : 'horizontal'}
              className={styles.handle}
              onPointerDown={() => startDrag(index)}
            />
          ) : null}
        </Fragment>
      ))}
    </div>
  )
}

/** Moves one boundary while keeping every size positive and summing to one. */
function redistribute(
  sizes: readonly number[],
  index: number,
  boundary: number,
): readonly number[] {
  const before = sizes.slice(0, index).reduce((total, size) => total + size, 0)
  const pair = (sizes[index] ?? 0) + (sizes[index + 1] ?? 0)
  const first = clamp(boundary - before, 0.1, pair - 0.1)
  return sizes.map((size, position) => {
    if (position === index) {
      return first
    }
    if (position === index + 1) {
      return pair - first
    }
    return size
  })
}

/** Keeps a size inside its allowed interval. */
function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}
