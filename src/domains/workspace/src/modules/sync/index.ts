/**
 * Synchronisation module.
 *
 * Publishes the capability that keeps several tabs of one document consistent.
 *
 * @packageDocumentation
 */
import { WorkspaceCapabilities } from '../../tokens'
import type { WorkspaceContext, WorkspaceModule } from '../workspace-module'
import { DocumentSyncService, type DocumentSyncCapability } from './document-sync-service'

export * from './document-sync-service'

/**
 * Mounts {@link DocumentSyncCapability} into the workspace.
 */
export const syncModule: WorkspaceModule<DocumentSyncCapability> = {
  name: 'sync',
  capability: WorkspaceCapabilities.Sync,
  create: (context: WorkspaceContext): DocumentSyncCapability => new DocumentSyncService(context),
}
