import { useCallback, useMemo, type DragEvent, type HTMLAttributes } from 'react'
import { writeTab } from './document-transfer'

/**
 * DOM props that turn a tab into a drag source.
 */
export type TabDragProps = Pick<HTMLAttributes<HTMLElement>, 'onDragStart'> & {
  /** Tells the browser the element may be dragged. */
  readonly draggable: true
}

/**
 * Makes tabs draggable, the way files are.
 *
 * A tab dragged onto a panel means "move this here", which is why the drag
 * carries the tab rather than its path: the workspace already holds the
 * document, and re-opening it would leave two copies behind.
 *
 * @returns A factory building the props of one tab.
 */
export function useTabDrag(): (tabId: string) => TabDragProps {
  const start = useCallback((tabId: string, event: DragEvent<HTMLElement>) => {
    if (!event.dataTransfer) {
      return
    }
    writeTab(event.dataTransfer, tabId)
    event.dataTransfer.effectAllowed = 'move'
  }, [])

  return useMemo(
    () => (tabId: string) => ({
      draggable: true as const,
      onDragStart: (event: DragEvent<HTMLElement>) => start(tabId, event),
    }),
    [start],
  )
}
