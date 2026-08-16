import { useCallback, useMemo, useState, type DragEvent, type HTMLAttributes } from 'react'
import { NotificationTokens } from '@xmled/notifications/abstractions'
import { StorageTokens, baseName } from '@xmled/storage/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { useService } from '../container/container-context'
import { applyDragImage } from './drag-image'
import { carriesNode, readNode, writeNode, type DraggedNode } from './node-transfer'

/**
 * What the file tree needs to make its rows draggable and droppable.
 */
export interface NodeDragAndDrop {
  /**
   * Describes a node on a drag that has just started.
   *
   * Called alongside whatever else the row wants to advertise: a file dragged
   * out of the tree carries both a document (drop it on a panel to open it)
   * and a node (drop it on a folder to move it), and where it lands decides
   * which of the two the drop zone reads.
   *
   * @param node - Node being dragged.
   * @param event - Event the drag engine raised.
   */
  readonly start: (node: DraggedNode, event: DragEvent<HTMLElement>) => void

  /**
   * Builds the drop-target props of one row.
   *
   * Only a folder can receive a node, so a file row gets nothing.
   *
   * @param node - Node the row shows.
   * @returns Attributes to spread on the row.
   */
  readonly propsFor: (node: DraggedNode) => HTMLAttributes<HTMLElement>
  /** Folder a drop would land in right now, `null` when nothing is over one. */
  readonly over: string | null
}

/**
 * Moving files and folders by dragging them onto a folder.
 *
 * The gesture stops here. What travels is a node and a destination — an
 * intent — and the storage domain decides whether it is legal and which
 * driver carries it out, exactly as a document drop produces a `Placement`
 * rather than a drag event (ADR 016, ADR 024).
 *
 * @returns Row props, the live drop target, and the last refusal.
 */
export function useNodeDragAndDrop(): NodeDragAndDrop {
  const storage = useService(StorageTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const notifications = useService(NotificationTokens.Centre)
  const [over, setOver] = useState<string | null>(null)

  const drop = useCallback(
    async (destination: string, event: DragEvent<HTMLElement>): Promise<void> => {
      const dragged = readNode(event.dataTransfer)
      setOver(null)
      if (!dragged) {
        return
      }
      event.preventDefault()
      event.stopPropagation()
      const moved = await storage.move({ path: dragged.path, destination }, dragged.kind)
      if (moved.ok) {
        await workspace.refreshFiles()
      } else {
        notifications.warn('Could not move that', moved.error.message, 'STORAGE')
      }
    },
    [storage, workspace, notifications],
  )

  const start = useCallback((node: DraggedNode, event: DragEvent<HTMLElement>): void => {
    if (!event.dataTransfer) {
      return
    }
    writeNode(event.dataTransfer, node)
    // A file can be copied into a panel or moved into a folder, so it has to
    // advertise both: a source offering only `copy` makes the browser refuse a
    // `move` drop outright — not-allowed cursor, and no drop event at all.
    event.dataTransfer.effectAllowed = node.kind === 'folder' ? 'move' : 'copyMove'
    applyDragImage(event, baseName(node.path), node.kind === 'folder' ? '🗀' : '🗎')
  }, [])

  const propsFor = useMemo(
    () =>
      (node: DraggedNode): HTMLAttributes<HTMLElement> =>
        node.kind === 'folder'
          ? {
              onDragOver: (event: DragEvent<HTMLElement>) => {
                if (!carriesNode(event.dataTransfer)) {
                  return
                }
                event.preventDefault()
                event.stopPropagation()
                event.dataTransfer.dropEffect = 'move'
                setOver(node.path)
              },
              onDragLeave: (event: DragEvent<HTMLElement>) => {
                if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
                  setOver((current) => (current === node.path ? null : current))
                }
              },
              onDrop: (event: DragEvent<HTMLElement>) => void drop(node.path, event),
            }
          : {},
    [drop],
  )

  return { start, propsFor, over }
}
