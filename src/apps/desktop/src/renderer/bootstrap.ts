import { createApplicationContainer, indexWorkspaceGraph } from '@xmled/app-config'
import type { Container } from '@xmled/ioc'
import { BridgeStorageDriver } from '@xmled/storage-drivers'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import type { DesktopBridge } from '../shared/bridge'
import { BridgePreferencesRepository, BridgeSessionRepository } from './adapters/bridge-adapters'

/**
 * Container of a booted window, plus the workspace it was booted on.
 */
export interface BootedApplication {
  /** Configured container the workbench resolves from. */
  readonly container: Container
  /** Absolute path of the open workspace. */
  readonly workspaceRoot: string
}

/**
 * Boots the renderer: adapters, container, workspace, and document graph.
 *
 * @param bridge - Preload bridge of the window.
 * @returns The booted container.
 */
export async function bootRenderer(bridge: DesktopBridge): Promise<BootedApplication> {
  const workspaceRoot = await bridge.workspace.root()
  const container = await createApplicationContainer({
    workspaceRoot,
    storage: new BridgeStorageDriver(bridge.files),
    preferences: new BridgePreferencesRepository(bridge),
    sessions: new BridgeSessionRepository(bridge),
    scope: 'desktop',
  })

  await container.resolve(WorkspaceTokens.Facade).boot(workspaceRoot)
  await indexWorkspaceGraph(container, workspaceRoot)

  return { container, workspaceRoot }
}
