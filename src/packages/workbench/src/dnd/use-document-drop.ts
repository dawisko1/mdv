import { useCallback, useState, type DragEvent } from 'react'
import { WorkspaceCapabilities, type Placement } from '@xmled/workspace/abstractions'
import { useWorkspaceCapability } from '../hooks/use-workspace-capability'
import { carriesPlacement, carriesTab, readDocument, readTab } from './document-transfer'

/**
 * Handlers and preview state of one drop zone.
 */
export interface DocumentDropZone {
  /** Handlers to spread on the element that accepts documents. */
  readonly dropProps: {
    onDragOverCapture: (event: DragEvent<HTMLElement>) => void
    onDragLeaveCapture: (event: DragEvent<HTMLElement>) => void
    onDropCapture: (event: DragEvent<HTMLElement>) => void
  }
  /** Where a drop would land right now, `null` when nothing is over the zone. */
  readonly preview: Placement | null
}

/**
 * Turns an element into a place documents can be dropped.
 *
 * This hook is the whole of the workbench's knowledge of drag and drop. It
 * translates pointer gestures into the workspace's own vocabulary — a
 * {@link Placement} — and asks the domain to open the document there. Swapping
 * the HTML drag API for a library means rewriting this file and nothing else.
 *
 * The handlers run in the capture phase and claim the gesture before it can
 * reach anything inside the panel. A text editor is a legitimate drop target in
 * its own right, so an editor sitting inside this zone would otherwise treat a
 * dragged file as text to insert. Foreign drags — text from another
 * application — are left alone and still land in the editor.
 *
 * @param panelId - Panel the element renders.
 * @returns Handlers to spread, and the live placement preview.
 */
export function useDocumentDrop(panelId: string): DocumentDropZone {
  const placement = useWorkspaceCapability(WorkspaceCapabilities.Placement)
  const [preview, setPreview] = useState<Placement | null>(null)

  const onDragOverCapture = useCallback(
    (event: DragEvent<HTMLElement>) => {
      if (!carriesPlacement(event.dataTransfer)) {
        return
      }
      // Without this the browser refuses the drop.
      event.preventDefault()
      event.stopPropagation()
      // A file arrives as a new tab; an open tab is relocated. The cursor says
      // which of the two is about to happen.
      event.dataTransfer.dropEffect = carriesTab(event.dataTransfer) ? 'move' : 'copy'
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

  const onDragLeaveCapture = useCallback((event: DragEvent<HTMLElement>) => {
    // Moving over a child raises a leave for the parent; ignore those.
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setPreview(null)
    }
  }, [])

  const onDropCapture = useCallback(
    (event: DragEvent<HTMLElement>) => {
      const target = preview
      setPreview(null)
      const tabId = readTab(event.dataTransfer)
      const path = readDocument(event.dataTransfer)
      if (!tabId && !path) {
        return
      }
      // Ours: claim it whatever happens next, so nothing underneath receives a
      // payload it would misread as text.
      event.preventDefault()
      event.stopPropagation()
      if (!target) {
        return
      }
      if (tabId) {
        placement.move({ tabId, placement: target })
        return
      }
      if (path) {
        void placement.open({ path, placement: target })
      }
    },
    [placement, preview],
  )

  return { dropProps: { onDragOverCapture, onDragLeaveCapture, onDropCapture }, preview }
}
