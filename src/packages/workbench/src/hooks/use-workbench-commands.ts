import { useEffect } from 'react'
import { LinkTokens } from '@mdv/link-viewer/abstractions'
import { ThemeTokens } from '@mdv/theme/abstractions'
import { WorkspaceTokens, type Command } from '@mdv/workspace/abstractions'
import { useOptionalService, useService } from '../container/container-context'
import { workbenchCommands } from '@mdv/workbench'
import { useCreateMissingDocument } from './use-missing-document'

/**
 * Registers the workbench commands and binds their key chords.
 *
 * @returns Nothing; the effect lives for as long as the workbench is mounted.
 */
export function useWorkbenchCommands(): void {
  const workspace = useService(WorkspaceTokens.Facade)
  const links = useOptionalService(LinkTokens.Facade)
  const themes = useOptionalService(ThemeTokens.Themes)
  const createMissing = useCreateMissingDocument()

  useEffect(() => {
    const commands = workbenchCommands(workspace, links, createMissing, themes)
    const unregister = workspace.registerCommands(commands)

    const onKeyDown = (event: KeyboardEvent): void => {
      // A key the editor already acted on — Ctrl+B for bold — is its, not the
      // workbench's: running both would embolden the text and hide the tree.
      if (event.defaultPrevented) {
        return
      }
      const command = commands.find((candidate) => matches(candidate, event))
      if (command) {
        event.preventDefault()
        void command.run()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      unregister()
    }
  }, [workspace, links, createMissing, themes])
}

/** Tests a keyboard event against the chord of a command. */
function matches(command: Command, event: KeyboardEvent): boolean {
  if (!command.keybinding) {
    return false
  }
  const parts = command.keybinding.split('-')
  const key = parts[parts.length - 1]?.toLowerCase() ?? ''
  return (
    event.key.toLowerCase() === key &&
    parts.includes('Ctrl') === (event.ctrlKey || event.metaKey) &&
    parts.includes('Shift') === event.shiftKey &&
    parts.includes('Alt') === event.altKey
  )
}
