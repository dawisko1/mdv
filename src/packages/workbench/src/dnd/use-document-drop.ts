import { useCallback, useState, type DragEvent } from 'react'
import { WorkspaceCapabilities, type Placement } from '@xmled/workspace'
import { useWorkspaceCapability } from '../hooks/use-workspace-capability'
import { carriesDocument, readDocument } from './document-transfer'

/**
 * Handlers and preview state of one drop zone.
 */
export interface DocumentDropZone {
  /** Handlers to spread on the element that accepts documents. */
  readonly dropProps: {
    onDragOver: (event: DragEvent<HTMLElement>) => void
    onDragLeave: (event: DragEvent<HTMLElement>) => void
    onDrop: (event: DragEvent<HTMLElement>) => void
  }
  /** Where a drop would land right now, `null` when nothing is over the zone. */
  readonly preview: Placement | null
}

/**
 * Turns an element into a place documents can be dropped.
 *
 * This hook is the whole of the workbench's knowledge of drag and drop. It
 * translates pointer events into the workspace's own vocabulary — a
 * {@link Placement} — and asks the domain to open the document there. Swapping
 * the HTML drag API for a library means rewriting this file and nothing else.
 *
 * @param panelId - Panel the element renders.
 * @returns Handlers to spread, and the live placement preview.
 */
export function useDocumentDrop(panelId: string): DocumentDropZone {
  const placement = useWorkspaceCapability(WorkspaceCapabilities.Placement)
  const [preview, setPreview] = useState<Placement | null>(null)

  const onDragOver = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (!carriesDocument(event.dataTransfer)) {
        return
      }
      // Without this the browser refuses the drop.
      event.preventDefault()
      event.dataTransfer.dropEffect = 'copy'
      const bounds = event.currentTarget.getBoundingClientRect()
      setPreview(
        placement.placementAt(
          panelId,
          { x: bounds.left, y: bounds.top, width: bounds.width, height: bounds.height },
          { x: event.clientX, y: event.clientY },
        ),
      )
    },
    [panelId, placement],
  )

  const onDragLeave = useCallback((event: DragEvent<HTMLElement>) => {
    // Moving over a child raises a leave for the parent; ignore those.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setPreview(null)
    }
  }, [])

  const onDrop = useCallback(
    (event: DragEvent<HTMLElement>) => {
      const path = readDocument(event.dataTransfer)
      const target = preview
      setPreview(null)
      if (!path || !target) {
        return
      }
      event.preventDefault()
      void placement.open({ path, placement: target })
    },
    [placement, preview],
  )

  return { dropProps: { onDragOver, onDragLeave, onDrop }, preview }
}
