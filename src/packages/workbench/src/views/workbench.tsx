import { type ReactElement } from 'react'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { EmptyState } from '@xmled/ui'
import { useService } from '../container/container-context'
import { useWorkbenchCommands } from '../hooks/use-workbench-commands'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import { CommandPalette } from './command-palette'
import { FileExplorer } from './file-explorer'
import { GraphView } from './graph-view'
import { PanelTree } from './panel-tree'
import { WorkbenchStatus } from './workbench-status'
import styles from './workbench.module.css'

/**
 * Root of the user interface.
 *
 * Composes the regions of the window and owns nothing else: every action is a
 * call on a facade resolved from the container.
 *
 * @returns The rendered workbench.
 */
export function Workbench(): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const state = useWorkspaceState()
  useWorkbenchCommands()

  if (!state.ready) {
    return (
      <div className={styles.shell} data-theme={state.preferences.theme}>
        <EmptyState title="Opening workspace…" hint={state.root} />
      </div>
    )
  }

  return (
    <div className={styles.shell} data-theme={state.preferences.theme}>
      <div className={styles.body}>
        {state.preferences.showFileTree ? <FileExplorer /> : null}
        <main className={styles.main} onMouseDown={() => workspace.setPaletteOpen(false)}>
          <PanelTree node={state.layout} />
        </main>
        {state.preferences.showGraph ? <GraphView /> : null}
      </div>
      <WorkbenchStatus />
      <CommandPalette />
    </div>
  )
}
