/**
 * Placement module.
 *
 * Publishes the capability to open a document at a chosen place in the layout.
 *
 * @packageDocumentation
 */
import { WorkspaceCapabilities } from '../../tokens'
import type { WorkspaceContext, WorkspaceModule } from '../workspace-module'
import { PlacementService, type PlacementCapability } from './placement-service'

export * from './placement-policy'
export * from './placement-service'

/**
 * Mounts {@link PlacementCapability} into the workspace.
 */
export const placementModule: WorkspaceModule<PlacementCapability> = {
  name: 'placement',
  capability: WorkspaceCapabilities.Placement,
  create: (context: WorkspaceContext): PlacementCapability => new PlacementService(context),
}
