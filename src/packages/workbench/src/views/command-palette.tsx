import { useCallback, useState, type ReactElement } from 'react'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { PaletteDialog } from '@xmled/ui'
import { useService } from '../container/container-context'
import { useWorkspaceState } from '../hooks/use-workspace-state'

/**
 * Command palette of the workbench.
 *
 * @returns The rendered palette.
 */
export function CommandPalette(): ReactElement {
  const workspace = useService(WorkspaceTokens.Facade)
  const state = useWorkspaceState()
  const [query, setQuery] = useState('')

  const close = useCallback(() => workspace.setPaletteOpen(false), [workspace])

  const choose = useCallback(
    (id: string) => {
      close()
      void workspace.runCommand(id)
    },
    [close, workspace],
  )

  return (
    <PaletteDialog
      open={state.paletteOpen}
      options={workspace.searchCommands(query).map((command) => ({
        id: command.id,
        title: command.title,
        category: command.category,
        ...(command.keybinding ? { shortcut: command.keybinding } : {}),
      }))}
      onQueryChange={setQuery}
      onChoose={choose}
      onClose={close}
    />
  )
}
