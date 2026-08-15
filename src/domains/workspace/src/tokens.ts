import { token } from '@xmled/ioc'
import type { PlacementCapability } from './modules'
import type { DocumentSyncCapability } from './modules'
import type { DocumentGateway, PreferencesRepository, SessionRepository } from './contracts'
import type { WorkspaceFacade } from './facade/workspace-facade'
import type { CommandRegistry } from './services/command-registry'
import type { FileTreeService } from './services/file-tree-service'
import type { PreferenceService } from './services/preference-service'
import type { SessionService } from './services/session-service'
import type { WorkspaceStore } from './services/workspace-store'

/**
 * Abstractions the workspace domain publishes to the container.
 */
export const WorkspaceTokens = {
  /** Facade consumed by the workbench. */
  Facade: token<WorkspaceFacade>('workspace.facade'),
  /** Cell holding the workbench state. */
  Store: token<WorkspaceStore>('workspace.store'),
  /** Boundary towards the editing domain. */
  Documents: token<DocumentGateway>('workspace.documents'),
  /** Storage of the user settings. */
  PreferencesRepository: token<PreferencesRepository>('workspace.preferences-repository'),
  /** Storage of the return point. */
  SessionRepository: token<SessionRepository>('workspace.session-repository'),
  /** Settings service. */
  Preferences: token<PreferenceService>('workspace.preferences'),
  /** Return point service. */
  Sessions: token<SessionService>('workspace.sessions'),
  /** Catalogue behind the command palette. */
  Commands: token<CommandRegistry>('workspace.commands'),
  /** Builder of the left sidebar tree. */
  FileTree: token<FileTreeService>('workspace.file-tree'),
} as const

/**
 * Capabilities the workspace modules mount into the facade.
 *
 * A consumer resolves one through `WorkspaceFacade.capability(token)`; the
 * facade itself gains no method per feature (ADR 015).
 */
export const WorkspaceCapabilities = {
  /** Opening a document at a chosen place in the layout. */
  Placement: token<PlacementCapability>('workspace.capability.placement'),
  /** Keeping several tabs of one document consistent. */
  Sync: token<DocumentSyncCapability>('workspace.capability.sync'),
} as const
