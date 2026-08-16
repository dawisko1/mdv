import type { DragEvent } from 'react'
import styles from './drag-image.module.css'

/** How far the pointer sits from the corner of the chip while dragging. */
const GRIP = 12

/**
 * Replaces the drag ghost with a small labelled chip.
 *
 * The browser's default ghost is a snapshot of the row being dragged: opaque,
 * full width, and large enough to hide the folder the user is aiming at. A
 * chip carrying the name is enough to say what is moving and leaves the drop
 * target visible, which is the thing the user actually needs to see.
 *
 * @param event - Drag event to attach the image to.
 * @param label - Name shown on the chip.
 * @param icon - Glyph shown before the name.
 */
export function applyDragImage(event: DragEvent<HTMLElement>, label: string, icon: string): void {
  const transfer = event.dataTransfer
  // jsdom has no drag image, and neither does every embedded webview.
  if (typeof transfer?.setDragImage !== 'function') {
    return
  }
  const chip = document.createElement('div')
  chip.className = styles.chip ?? ''
  const glyph = document.createElement('span')
  glyph.className = styles.icon ?? ''
  glyph.textContent = icon
  chip.append(glyph, document.createTextNode(label))
  document.body.append(chip)
  transfer.setDragImage(chip, GRIP, GRIP)
  // The element has to outlive this event for the browser to snapshot it, and
  // must not outlive the frame, or it stays in the document.
  window.setTimeout(() => chip.remove(), 0)
}
