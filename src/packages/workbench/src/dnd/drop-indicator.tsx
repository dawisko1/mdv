import type { ReactElement } from 'react'
import type { Placement } from '@xmled/workspace/abstractions'
import styles from './drop-indicator.module.css'

/**
 * Props of {@link DropIndicator}.
 */
export interface DropIndicatorProps {
  /** Where a drop would land, `null` to render nothing. */
  readonly placement: Placement | null
}

/**
 * Shows where a dragged document would land.
 *
 * A full overlay means "open in this panel"; a band along one side means the
 * panel will be split and the document opened in the new half.
 *
 * @param props - Indicator props.
 * @returns The overlay, or nothing when no drag is over the panel.
 */
export function DropIndicator({ placement }: DropIndicatorProps): ReactElement | null {
  if (!placement) {
    return null
  }
  const shape = placement.kind === 'panel' ? styles.panel : styles[placement.edge]
  return (
    <div
      className={`${styles.indicator} ${shape}`}
      data-testid="drop-indicator"
      data-placement={placement.kind === 'panel' ? 'panel' : placement.edge}
      aria-hidden="true"
    />
  )
}
