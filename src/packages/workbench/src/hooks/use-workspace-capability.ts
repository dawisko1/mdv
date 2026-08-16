import { useMemo } from 'react'
import type { Token } from '@xmled/ioc'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { useService } from '../container/container-context'

/**
 * Resolves a capability mounted into the workspace.
 *
 * Capabilities arrive as modules at boot rather than as methods on the facade
 * (ADR 015), so a view asks for the one it needs by token.
 *
 * @param capability - Token the module published.
 * @returns The capability implementation.
 */
export function useWorkspaceCapability<T>(capability: Token<T>): T {
  const workspace = useService(WorkspaceTokens.Facade)
  return useMemo(() => workspace.capability(capability), [workspace, capability])
}
