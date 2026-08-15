import { useCallback, type DragEvent } from 'react'
import { writeDocument } from './document-transfer'

/**
 * Makes something a source of a document drags.
 *
 * @returns A handler to give the draggable element, taking the path it stands
 * for and the event the drag engine raised.
 */
export function useDocumentDrag(): (path: string, event: DragEvent<HTMLElement>) => void {
  return useCallback((path: string, event: DragEvent<HTMLElement>) => {
    if (!event.dataTransfer) {
      return
    }
    writeDocument(event.dataTransfer, path)
    event.dataTransfer.effectAllowed = 'copy'
  }, [])
}
