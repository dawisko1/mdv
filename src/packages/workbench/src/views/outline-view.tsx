import { useMemo, type ReactElement } from 'react'
import { EditorTokens, type OutlineNode } from '@xmled/editor/abstractions'
import { WorkspaceTokens, type TabState } from '@xmled/workspace/abstractions'
import { EmptyState, TreeView, type TreeItem } from '@xmled/ui'
import { useService } from '../container/container-context'
import { useWorkspaceState } from '../hooks/use-workspace-state'

/**
 * Props of {@link OutlineView}.
 */
export interface OutlineViewProps {
  /** Tab whose document is being viewed. */
  readonly tab: TabState
}

/**
 * Structural view of a document: the tree of its elements.
 *
 * Activating a node moves the caret there and switches the tab back to the
 * editor, which makes the outline a navigation aid rather than a second mode.
 *
 * @param props - Outline props.
 * @returns The rendered tree.
 */
export function OutlineView({ tab }: OutlineViewProps): ReactElement {
  const editor = useService(EditorTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const state = useWorkspaceState()
  const content = state.buffers[tab.documentId]?.content ?? ''

  const outline = useMemo(() => editor.outlineOf(content), [editor, content])
  const items = useMemo(() => outline.map(toTreeItem), [outline])
  const offsets = useMemo(() => collectOffsets(outline), [outline])

  if (items.length === 0) {
    return <EmptyState title="Nothing to outline" hint="The document holds no elements yet." />
  }

  return (
    <TreeView
      label={`Outline of ${tab.title}`}
      items={items}
      defaultExpanded={items.map((item) => item.id)}
      onSelect={(id) => {
        workspace.setCaret(tab.documentId, offsets.get(id) ?? 0)
        workspace.setTabMode(tab.id, 'editor')
      }}
    />
  )
}

/** Maps a domain outline node onto a tree row. */
function toTreeItem(node: OutlineNode): TreeItem {
  return {
    id: node.id,
    label: node.name,
    detail: node.detail,
    children: node.children.map(toTreeItem),
  }
}

/** Indexes the offset each outline row navigates to. */
function collectOffsets(nodes: readonly OutlineNode[]): Map<string, number> {
  const offsets = new Map<string, number>()
  const visit = (list: readonly OutlineNode[]): void => {
    for (const node of list) {
      offsets.set(node.id, node.selectionOffset)
      visit(node.children)
    }
  }
  visit(nodes)
  return offsets
}
