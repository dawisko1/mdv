import { useCallback, useSyncExternalStore } from 'react'
import { WorkspaceTokens, type WorkspaceState } from '@xmled/workspace/abstractions'
import { useService } from '../container/container-context'

/**
 * Subscribes the calling component to the workbench state.
 *
 * @returns The current workspace state, re-rendering on every change.
 */
export function useWorkspaceState(): WorkspaceState {
  const workspace = useService(WorkspaceTokens.Facade)
  const subscribe = useCallback(
    (notify: () => void) => workspace.changes.subscribe(notify),
    [workspace],
  )
  const snapshot = useCallback(() => workspace.state, [workspace])
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
