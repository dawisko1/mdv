/**
 * Workbench.
 *
 * The whole user interface of the product, built on the domain facades it
 * resolves from the container. It runs unchanged inside Electron, a browser
 * tab, or Storybook — the host only has to provide a configured container.
 *
 * @packageDocumentation
 */
export { Workbench } from './views/workbench'
export { ContainerProvider, useContainer, useService } from './container/container-context'
export { useWorkspaceState } from './hooks/use-workspace-state'
export { useDocumentInFocus } from './hooks/use-document-in-focus'
export { useNotifications } from './hooks/use-notifications'
export { useBackgroundTasks, useTaskNotifications } from './hooks/use-background-tasks'
export { useCreateMissingDocument } from './hooks/use-missing-document'
export type { GraphRendererProps } from './views/graph-renderer'
export { GraphTokens } from './views/graph-renderer'
export { NotificationHost } from './views/notification-host'
export { useWorkspaceCapability } from './hooks/use-workspace-capability'
export * from './dnd'
export { workbenchCommands } from './commands/workbench-commands'
export { EditorSurface } from './views/editor-surface'
export { OutlineView } from './views/outline-view'
export { PreviewView } from './views/preview-view'
export { DocumentView, type DocumentMode } from './views/document-view'
export { FileExplorer } from './views/file-explorer'
export { GraphView } from './views/graph-view'
export { CommandPalette } from './views/command-palette'
export { PanelTree } from './views/panel-tree'
export { ProblemsView, PROBLEMS_VIEW } from './views/problems-view'
export { DocumentMetricsView, METRICS_VIEW } from './views/document-metrics'
