import { type ReactElement } from 'react'
import {
  WorkspaceTokens,
  clampFileTreeWidth,
  MAX_FILE_TREE_WIDTH,
  MIN_FILE_TREE_WIDTH,
} from '@xmled/workspace/abstractions'
import { EmptyState, ResizeHandle } from '@xmled/ui'
import { useService } from '../container/container-context'
import { useTheme } from '../hooks/use-theme'
import { useWorkbenchCommands } from '../hooks/use-workbench-commands'
import { useWorkspaceState } from '../hooks/use-workspace-state'
import { CommandPalette } from './command-palette'
import { FileExplorer } from './file-explorer'
import { NotificationHost } from './notification-host'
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
  useTheme()
  useWorkbenchCommands()

  if (!state.ready) {
    return (
      <div className={styles.shell}>
        <EmptyState title="Opening workspace…" hint={state.root} />
      </div>
    )
  }

  return (
    // No `data-theme` here: the theme is published on the root element, and a
    // second declaration on a descendant would win over it for this subtree —
    // which is how the palette stopped reaching the workbench (ADR 029).
    <div className={styles.shell}>
      <div className={styles.body}>
        {state.preferences.showFileTree ? (
          <>
            <FileExplorer />
            <ResizeHandle
              label="Resize the file tree"
              size={state.preferences.fileTreeWidth}
              min={MIN_FILE_TREE_WIDTH}
              max={MAX_FILE_TREE_WIDTH}
              onResize={(width) =>
                void workspace.updatePreferences({ fileTreeWidth: clampFileTreeWidth(width) })
              }
            />
          </>
        ) : null}
        <main className={styles.main} onMouseDown={() => workspace.setPaletteOpen(false)}>
          <PanelTree node={state.layout} />
        </main>
      </div>
      <WorkbenchStatus />
      <CommandPalette />
      <NotificationHost />
    </div>
  )
}
