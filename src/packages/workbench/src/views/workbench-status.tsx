import { useMemo, type ReactElement } from 'react'
import { EditorTokens } from '@xmled/editor/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { StatusBar, type StatusItem } from '@xmled/ui'
import { useService } from '@xmled/workbench'
import { useWorkspaceState } from '@xmled/workbench'

/**
 * Bottom strip reporting the state of the active document.
 *
 * @returns The rendered status bar.
 */
export function WorkbenchStatus(): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const editor = useService(EditorTokens.Facade)
  const state = useWorkspaceState()
  const tab = workspace.activeTab()
  const buffer = tab ? state.buffers[tab.documentId] : undefined

  const items = useMemo<StatusItem[]>(() => {
    if (!tab || !buffer) {
      return [{ id: 'idle', label: 'No document open' }]
    }
    const diagnostics = editor.diagnose(tab.documentId, buffer.content)
    const errors = diagnostics.filter((item) => item.severity === 'error').length
    const warnings = diagnostics.filter((item) => item.severity === 'warning').length
    return [
      { id: 'path', label: tab.path },
      { id: 'dirty', label: buffer.content === buffer.savedContent ? 'Saved' : 'Modified' },
      {
        id: 'errors',
        label: `${errors} error${errors === 1 ? '' : 's'}`,
        tone: errors > 0 ? 'error' : 'neutral',
        alignEnd: true,
      },
      {
        id: 'warnings',
        label: `${warnings} language hint${warnings === 1 ? '' : 's'}`,
        tone: warnings > 0 ? 'warning' : 'neutral',
      },
    ]
  }, [tab, buffer, editor])

  return <StatusBar items={items} />
}
