/**
 * Workspace domain.
 *
 * Owns what the user sees around the text: the file tree, the tabs, the split
 * panels, the command palette, the preferences, and the return point that
 * brings the application back where it was left.
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: see the note in the storage domain's entry point.
export { WorkspaceFacade, initialWorkspaceState } from './facade/workspace-facade'
export * from './provider'

export * from './modules'
export * from './services/layout-operations'
export { DocumentOpener } from './services/document-opener'
export { WorkspaceStore } from './services/workspace-store'
export { CommandRegistry } from './services/command-registry'
export { PreferenceService } from './services/preference-service'
export { SessionService } from './services/session-service'
export { FileTreeService } from './services/file-tree-service'
