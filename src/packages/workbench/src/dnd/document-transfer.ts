/**
 * Media type identifying a document dragged inside the workbench.
 *
 * A private type keeps the workbench from reacting to arbitrary drags — a file
 * from the desktop, a selection from another tab — and lets a drop zone
 * recognise its own payload while the pointer is still moving, when browsers
 * expose the types of a transfer but not its contents.
 */
export const DOCUMENT_MEDIA_TYPE = 'application/x-xmled-document'

/**
 * The part of `DataTransfer` this module uses.
 *
 * Declaring the slice keeps the helpers testable without a DOM and documents
 * exactly how little of the drag engine the workbench depends on.
 */
export interface DocumentTransfer {
  /** Media types carried by the drag. */
  readonly types: readonly string[]
  /**
   * Reads one payload.
   *
   * @param format - Media type to read.
   * @returns The payload, empty when unreadable.
   */
  getData(format: string): string
  /**
   * Writes one payload.
   *
   * @param format - Media type to write.
   * @param data - Payload to carry.
   */
  setData(format: string, data: string): void
}

/**
 * Describes a dragged document on a transfer.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @param path - Absolute path of the document being dragged.
 */
export function writeDocument(transfer: DocumentTransfer, path: string): void {
  transfer.setData(DOCUMENT_MEDIA_TYPE, path)
  transfer.setData('text/plain', path)
}

/**
 * Reads the document a transfer carries.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @returns The path, or `null` when the drag is not one of ours.
 */
export function readDocument(transfer: DocumentTransfer | null): string | null {
  if (!transfer || !carriesDocument(transfer)) {
    return null
  }
  return transfer.getData(DOCUMENT_MEDIA_TYPE) || null
}

/**
 * Tests whether a transfer carries a workbench document.
 *
 * Usable while the pointer is moving, where the payload itself is hidden.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @returns True when the drag started in the workbench.
 */
export function carriesDocument(transfer: DocumentTransfer | null): boolean {
  return Boolean(transfer && [...transfer.types].includes(DOCUMENT_MEDIA_TYPE))
}
