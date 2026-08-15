import type { ClockPort, FileSystemPort, LoggerPort } from '@xmled/common'
import {
  ObservabilityServiceProvider,
  ObservabilityTokens,
  type LogDriver,
  type TimeSource,
} from '@xmled/observability'
import { CoreTokens, ServiceContainer, installProviders, type ServiceProvider } from '@xmled/ioc'
import { EditorServiceProvider, EditorTokens } from '@xmled/editor'
import { LinkTokens, LinkViewerServiceProvider } from '@xmled/link-viewer'
import {
  WorkspaceServiceProvider,
  WorkspaceTokens,
  type PreferencesRepository,
  type SessionRepository,
} from '@xmled/workspace'
import { formatConfig } from './editor'
import { observabilityConfig } from './observability'
import { EditorDocumentGateway } from './adapters/editor-document-gateway'

/**
 * Boundaries the host runtime must supply.
 *
 * Everything else is decided here: this is the single place in the product
 * where an abstraction is tied to a concrete implementation.
 */
export interface RuntimeBindings {
  /** Absolute path of the workspace being opened. */
  readonly workspaceRoot: string
  /** Storage boundary of the host. */
  readonly fileSystem: FileSystemPort
  /** Storage of the user settings. */
  readonly preferences: PreferencesRepository
  /** Storage of the return point. */
  readonly sessions: SessionRepository
  /** Wall clock, defaulted to the system clock. */
  readonly clock?: ClockPort
  /**
   * Where observability records go. A host binds the driver its platform can
   * support — a console in a browser, JSON on a server, memory in a test — and
   * nothing above it knows the difference.
   */
  readonly logDriver?: LogDriver
  /** Clocks used for durations, defaulted to the platform's best. */
  readonly time?: TimeSource
  /** Scope of the root logger, usually the name of the host. */
  readonly scope?: string
  /** True to install the link viewer domain, on by default. */
  readonly withLinkViewer?: boolean
}

/**
 * Builds and boots the application container.
 *
 * @param runtime - Boundaries supplied by the host.
 * @returns The container, with every provider registered and booted.
 */
export async function createApplicationContainer(
  runtime: RuntimeBindings,
): Promise<ServiceContainer> {
  const container = new ServiceContainer()
  registerCoreBindings(container, runtime)
  registerBridges(container)
  await installProviders(container, buildProviders(runtime))
  return container
}

/** Binds the boundaries the host owns. */
function registerCoreBindings(container: ServiceContainer, runtime: RuntimeBindings): void {
  container.value(CoreTokens.FileSystem, runtime.fileSystem)
  container.value(CoreTokens.Clock, runtime.clock ?? { now: () => Date.now() })
  container.value(WorkspaceTokens.PreferencesRepository, runtime.preferences)
  container.value(WorkspaceTokens.SessionRepository, runtime.sessions)
  // The narrow logging port older consumers depend on is the same instrument,
  // so there is one place records come from whichever contract is resolved.
  container.singleton<LoggerPort>(CoreTokens.Logger, (c) => c.resolve(ObservabilityTokens.Logger))
}

/** Binds the adapters that join two domains without coupling them. */
function registerBridges(container: ServiceContainer): void {
  container.singleton(
    WorkspaceTokens.Documents,
    (c) => new EditorDocumentGateway(c.resolve(EditorTokens.Facade)),
  )
}

/** Lists the providers to install, in registration order. */
function buildProviders(runtime: RuntimeBindings): ServiceProvider[] {
  const providers: ServiceProvider[] = [
    new ObservabilityServiceProvider({
      severity: observabilityConfig.severity,
      scope: runtime.scope ?? 'xmled',
      ...(runtime.logDriver ? { driver: runtime.logDriver } : {}),
      ...(runtime.time ? { time: runtime.time } : {}),
    }),
    new EditorServiceProvider({
      workspaceRoot: runtime.workspaceRoot,
      formatOptions: formatConfig,
    }),
  ]
  if (runtime.withLinkViewer !== false) {
    providers.push(new LinkViewerServiceProvider())
  }
  providers.push(new WorkspaceServiceProvider({ workspaceRoot: runtime.workspaceRoot }))
  return providers
}

/**
 * Indexes the document graph once the container is ready.
 *
 * @param container - Booted container.
 * @param root - Workspace root to index.
 */
export async function indexWorkspaceGraph(
  container: ServiceContainer,
  root: string,
): Promise<void> {
  if (container.has(LinkTokens.Facade)) {
    await container.resolve(LinkTokens.Facade).indexWorkspace(root)
  }
}
