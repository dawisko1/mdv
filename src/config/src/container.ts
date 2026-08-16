import type { ClockPort, FileSystemPort, LoggerPort } from '@xmled/common'
import {
  ObservabilityServiceProvider,
  ObservabilityTokens,
  type LogDriver,
  type ProfileSink,
  type TimeSource,
} from '@xmled/observability'
import { CoreTokens, ServiceContainer, installProviders, type ServiceProvider } from '@xmled/ioc'
import { EditorServiceProvider, EditorTokens } from '@xmled/editor'
import { IndexerServiceProvider, IndexerTokens } from '@xmled/indexer'
import { LinkTokens, LinkViewerServiceProvider } from '@xmled/link-viewer'
import { EventServiceProvider } from '@xmled/events'
import { ThemeServiceProvider } from '@xmled/theme'
import { NotificationServiceProvider } from '@xmled/notifications'
import { StorageServiceProvider, StorageTokens, type StorageDriver } from '@xmled/storage'
import {
  defaultPreferences,
  WorkspaceServiceProvider,
  WorkspaceTokens,
  type PreferencesRepository,
  type SessionRepository,
} from '@xmled/workspace'
import { formatConfig } from './editor'
import { indexerConfig } from './indexer'
import { workbenchConfig } from './workbench'
import { observabilityConfig } from './observability'
import { profilingSettings } from './profiler'
import { DriverFileSystem } from './adapters/driver-file-system'
import { EditorDocumentGateway } from './adapters/editor-document-gateway'
import { NotificationBridgeServiceProvider } from './providers/notification-bridge-provider'
import { WorkspaceIndexServiceProvider } from './providers/workspace-index-provider'

/**
 * Boundaries the host runtime must supply.
 *
 * Everything else is decided here: this is the single place in the product
 * where an abstraction is tied to a concrete implementation.
 */
export interface RuntimeBindings {
  /** Absolute path of the workspace being opened. */
  readonly workspaceRoot: string
  /**
   * The system that actually holds the user's files.
   *
   * This is the one binding that decides what "the file system" means for a
   * host: `node:fs` on a desktop main process, the preload bridge in its
   * renderer, the API in a browser, a map in a test. Everything above it —
   * including the narrow {@link FileSystemPort} the editor and the index read
   * through — is derived from this (ADR 024).
   */
  readonly storage: StorageDriver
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
  /**
   * Where a profile is written when `PROFILER_ENABLE` is on. A host that can
   * write files binds a file sink; without one the spans are kept in memory.
   */
  readonly profileSink?: ProfileSink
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
  container.value(StorageTokens.Driver, runtime.storage)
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
  // Reading a file is the narrow half of storage, and the half three other
  // domains need. They keep asking for a `FileSystemPort` and never learn that
  // a driver, chosen by the host, is what answers.
  container.singleton<FileSystemPort>(
    CoreTokens.FileSystem,
    (c) => new DriverFileSystem(c.resolve(StorageTokens.Facade)),
  )
}

/** Lists the providers to install, in registration order. */
function buildProviders(runtime: RuntimeBindings): ServiceProvider[] {
  const providers: ServiceProvider[] = [
    new ObservabilityServiceProvider({
      severity: observabilityConfig.severity,
      scope: runtime.scope ?? 'xmled',
      profiling: profilingSettings(),
      ...(runtime.logDriver ? { driver: runtime.logDriver } : {}),
      ...(runtime.time ? { time: runtime.time } : {}),
      ...(runtime.profileSink ? { profileSink: runtime.profileSink } : {}),
    }),
    // The bus first: everything below announces onto it, and providers
    // subscribe at boot.
    new EventServiceProvider(),
    new ThemeServiceProvider(),
    new NotificationServiceProvider({ edge: workbenchConfig.notificationEdge }),
    // Storage comes before the domains that read through it: its facade is
    // what `CoreTokens.FileSystem` resolves to.
    new StorageServiceProvider(),
    new EditorServiceProvider({
      workspaceRoot: runtime.workspaceRoot,
      formatOptions: formatConfig,
    }),
  ]
  if (runtime.withLinkViewer !== false) {
    providers.push(new LinkViewerServiceProvider())
  }
  providers.push(
    new IndexerServiceProvider({
      root: runtime.workspaceRoot,
      extensions: indexerConfig.extensions,
    }),
    new WorkspaceServiceProvider({
      workspaceRoot: runtime.workspaceRoot,
      // Defaults only: whatever the user has already chosen is read back from
      // storage on boot and wins over the deployment's settings.
      preferences: { ...defaultPreferences, edgeThreshold: workbenchConfig.edgeThreshold },
    }),
    // Last: they boot by wiring domains that must already be registered.
    new WorkspaceIndexServiceProvider(),
    new NotificationBridgeServiceProvider(),
  )
  return providers
}

/**
 * Reads the workspace into every index once the container is ready.
 *
 * Both passes are deliberately outside the boot sequence: a host that opens a
 * large workspace can show its window first and let the corpus arrive after,
 * and a host that has no corpus at all — a story, a test — simply never calls
 * this.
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
  if (container.has(IndexerTokens.Facade)) {
    await container.resolve(IndexerTokens.Facade).scan()
  }
}
