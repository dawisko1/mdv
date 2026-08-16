import type { ClockPort } from '@xmled/common'
import { createApplicationContainer } from '@xmled/app-config'
import type { Container } from '@xmled/ioc'
import type { StorageDriver } from '@xmled/storage/abstractions'
import {
  WorkspaceTokens,
  type PreferencesRepository,
  type SessionRepository,
} from '@xmled/workspace/abstractions'

/**
 * Boundaries a mobile runtime has to provide.
 *
 * Phase 3 fills these in with the platform's own storage; everything above
 * them — the domains and the workbench logic — is already shared.
 */
export interface MobileRuntime {
  /** Absolute path or virtual root of the workspace. */
  readonly workspaceRoot: string
  /**
   * The system holding the user's files.
   *
   * Phase 3 writes one driver against the platform's own storage API and
   * everything above it — the domains, the intents, the workbench logic — is
   * already shared (ADR 024).
   */
  readonly storage: StorageDriver
  /** Settings storage of the platform. */
  readonly preferences: PreferencesRepository
  /** Return point storage of the platform. */
  readonly sessions: SessionRepository
  /** Wall clock, defaulted to the system clock. */
  readonly clock?: ClockPort
}

/**
 * Boots the shared application on a mobile runtime.
 *
 * The mobile app owns its views — a touch interface is not a resized desktop —
 * but it resolves the very same facades from the very same container.
 *
 * @param runtime - Boundaries supplied by the platform.
 * @returns The booted container.
 */
export async function bootMobile(runtime: MobileRuntime): Promise<Container> {
  const container = await createApplicationContainer({
    workspaceRoot: runtime.workspaceRoot,
    storage: runtime.storage,
    preferences: runtime.preferences,
    sessions: runtime.sessions,
    ...(runtime.clock ? { clock: runtime.clock } : {}),
  })
  await container.resolve(WorkspaceTokens.Facade).boot(runtime.workspaceRoot)
  return container
}
