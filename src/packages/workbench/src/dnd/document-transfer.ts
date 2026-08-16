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
 * Media type identifying an open tab dragged inside the workbench.
 *
 * Kept apart from {@link DOCUMENT_MEDIA_TYPE} because the two mean different
 * things on drop: a document arrives, a tab relocates. A drop zone can tell
 * them apart from the media type alone, before the payload is readable.
 */
export const TAB_MEDIA_TYPE = 'application/x-xmled-tab'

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
 * Only the private media type is written. A `text/plain` copy would be helpful
 * outside the application and harmful inside it: a text editor accepts plain
 * text drops by inserting them, so dragging a file over an open document would
 * type its path into the prose.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @param path - Absolute path of the document being dragged.
 */
export function writeDocument(transfer: DocumentTransfer, path: string): void {
  transfer.setData(DOCUMENT_MEDIA_TYPE, path)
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

/**
 * Describes a dragged tab on a transfer.
 *
 * Carries the private media type alone, for the reason given on
 * {@link writeDocument}: a tab dragged across an editor must not type its own
 * title into the document.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @param tabId - Identifier of the tab being dragged.
 */
export function writeTab(transfer: DocumentTransfer, tabId: string): void {
  transfer.setData(TAB_MEDIA_TYPE, tabId)
}

/**
 * Reads the tab a transfer carries.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @returns The tab identifier, or `null` when the drag carries no tab.
 */
export function readTab(transfer: DocumentTransfer | null): string | null {
  if (!transfer || !carriesTab(transfer)) {
    return null
  }
  return transfer.getData(TAB_MEDIA_TYPE) || null
}

/**
 * Tests whether a transfer carries an open tab.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @returns True when a tab is being moved.
 */
export function carriesTab(transfer: DocumentTransfer | null): boolean {
  return Boolean(transfer && [...transfer.types].includes(TAB_MEDIA_TYPE))
}

/**
 * Tests whether a transfer carries anything a panel can receive.
 *
 * @param transfer - Carrier supplied by the drag engine.
 * @returns True for a document or a tab.
 */
export function carriesPlacement(transfer: DocumentTransfer | null): boolean {
  return carriesDocument(transfer) || carriesTab(transfer)
}
