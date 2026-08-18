import { WorkspaceTokens, type PanelNode, type TabState } from '@xmled/workspace/abstractions'
import { useService } from '../container/container-context'
import { useWorkspaceState } from '../hooks/use-workspace-state'

/**
 * The document a view about "the current document" should be about.
 *
 * Not simply the active tab. A view opened as a tab of its own *is* the active
 * tab the moment it appears, so a metrics panel asking which document is active
 * gets itself and reports that nothing is open — which is the one answer it must
 * never give (ADR 038).
 *
 * So the active tab is used when it holds a document, and otherwise the nearest
 * one that does: the active panel first, because that is where the reader was
 * looking, and any panel after that.
 *
 * @returns The tab holding the document in focus, or `null` when none is open.
 */
export function useDocumentInFocus(): TabState | null {
  const workspace = useService(WorkspaceTokens.Facade)
  const state = useWorkspaceState()
  const active = workspace.activeTab()
  if (active && active.documentId !== '') {
    return active
  }
  const panels = [...leavesOf(state.layout)]
  const preferred = panels.find((panel) => panel.id === state.activePanelId)
  const ordered = preferred ? [preferred, ...panels.filter((panel) => panel !== preferred)] : panels
  for (const panel of ordered) {
    const found = panel.tabs.find((tab) => tab.documentId !== '')
    if (found) {
      return found
    }
  }
  return null
}

/** Every leaf of a panel tree, in display order. */
function* leavesOf(node: PanelNode): Generator<Extract<PanelNode, { kind: 'leaf' }>> {
  if (node.kind === 'leaf') {
    yield node
    return
  }
  for (const child of node.children) {
    yield* leavesOf(child)
  }
}
