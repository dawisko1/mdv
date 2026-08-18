import type { ClockPort, FileSystemPort, LoggerPort } from '@xmled/common'
import {
  ObservabilityServiceProvider,
  ObservabilityTokens,
  type LogDriver,
  type ProfileSink,
  type TimeSource,
} from '@xmled/observability'
import { CoreTokens, ServiceContainer, installProviders, type ServiceProvider } from '@xmled/ioc'
import { AgentServiceProvider } from '@xmled/agent'
import { EditorServiceProvider, EditorTokens } from '@xmled/editor'
import { IndexerServiceProvider } from '@xmled/indexer'
import { LinkViewerServiceProvider } from '@xmled/link-viewer'
import { EventServiceProvider } from '@xmled/events'
import { ThemeServiceProvider } from '@xmled/theme'
import { NotificationServiceProvider } from '@xmled/notifications'
import { TaskServiceProvider, TaskTokens } from '@xmled/tasks'
import { StorageServiceProvider, StorageTokens, type StorageDriver } from '@xmled/storage'
import { TraceFileSink } from '@xmled/storage-drivers'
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
import { profilerConfig, profilingSettings } from './profiler'
import { DriverFileSystem } from './adapters/driver-file-system'
import { DriverRanges } from './adapters/driver-ranges'
import { OpenWorkspaceRoot } from './adapters/open-workspace-root'
import { CentreLongWork } from './adapters/centre-long-work'
import { EditorDocumentGateway } from './adapters/editor-document-gateway'
import { ContainerLifecycleServiceProvider } from './providers/container-lifecycle-provider'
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
  // One holder, shared by everything that needs a root, so opening a folder
  // moves them together instead of leaving each with the one it captured.
  const root = new OpenWorkspaceRoot(runtime.workspaceRoot)
  registerCoreBindings(container, runtime, root)
  registerBridges(container)
  await installProviders(container, buildProviders(runtime, root))
  return container
}

/** Binds the boundaries the host owns. */
function registerCoreBindings(
  container: ServiceContainer,
  runtime: RuntimeBindings,
  root: OpenWorkspaceRoot,
): void {
  container.value(StorageTokens.Driver, runtime.storage)
  container.value(CoreTokens.WorkspaceRoot, root)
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
  // The editor asks for four operations; storage offers a domain. Adapting one
  // to the other here is what lets the editor open a document larger than
  // memory without learning what a driver is (ADR 034).
  container.singleton(
    EditorTokens.RangedStorage,
    (c) => new DriverRanges(c.resolve(StorageTokens.Driver)),
  )
  // The editor asks for somewhere to report work too long for one frame; the
  // task centre holds running work and knows nothing about documents. Neither
  // learns of the other (ADR 036).
  container.singleton(
    EditorTokens.LongWork,
    (c) => new CentreLongWork(c.resolve(TaskTokens.Centre), c.resolve(TaskTokens.Yielding)),
  )
}

/**
 * Chooses where a profile is written.
 *
 * The observability package defaults its sink to memory, which is the right
 * default for it: turning profiling on must not fail on a platform with nowhere
 * to write. But nothing then bound anything else, so `PROFILER_ENABLE` collected
 * spans into memory and dropped them, and `PROFILER_FILE` named a file that was
 * never created.
 *
 * Decided here, before the providers are installed, because the profiler takes
 * its sink when it is built — binding one afterwards leaves it holding the sink
 * it was given at boot. A host that supplied its own keeps it.
 *
 * @param runtime - Bindings the host supplied.
 * @returns The provider option, or nothing to leave the default in place.
 */
function profileSinkOf(runtime: RuntimeBindings): { profileSink?: ProfileSink } {
  if (runtime.profileSink) {
    return { profileSink: runtime.profileSink }
  }
  return profilerConfig.enabled
    ? { profileSink: new TraceFileSink(runtime.storage, { path: profilerConfig.file }) }
    : {}
}

/** Lists the providers to install, in registration order. */
function buildProviders(runtime: RuntimeBindings, root: OpenWorkspaceRoot): ServiceProvider[] {
  const providers: ServiceProvider[] = [
    new ObservabilityServiceProvider({
      severity: observabilityConfig.severity,
      scope: runtime.scope ?? 'xmled',
      profiling: profilingSettings(),
      ...(runtime.logDriver ? { driver: runtime.logDriver } : {}),
      ...(runtime.time ? { time: runtime.time } : {}),
      ...profileSinkOf(runtime),
    }),
    // The bus first: everything below announces onto it, and providers
    // subscribe at boot.
    new EventServiceProvider(),
    new ThemeServiceProvider(),
    new NotificationServiceProvider({ edge: workbenchConfig.notificationEdge }),
    // Before the domains: the editing domain reports its long work into it.
    new TaskServiceProvider(),
    // Storage comes before the domains that read through it: its facade is
    // what `CoreTokens.FileSystem` resolves to.
    new StorageServiceProvider(),
    new EditorServiceProvider({
      workspaceRoot: root,
      formatOptions: formatConfig,
    }),
  ]
  if (runtime.withLinkViewer !== false) {
    providers.push(new LinkViewerServiceProvider({ workspaceRoot: root }))
  }
  providers.push(
    new IndexerServiceProvider({
      root,
      extensions: indexerConfig.extensions,
    }),
    new WorkspaceServiceProvider({
      workspaceRoot: runtime.workspaceRoot,
      // Defaults only: whatever the user has already chosen is read back from
      // storage on boot and wins over the deployment's settings.
      preferences: { ...defaultPreferences, edgeThreshold: workbenchConfig.edgeThreshold },
    }),
    // Last: they boot by wiring domains that must already be registered.
    // After the domains, so the capabilities it offers are already registered
    // by the time anything asks the agent what it can do.
    new AgentServiceProvider(),
    new WorkspaceIndexServiceProvider(root),
    new NotificationBridgeServiceProvider(),
    // Last of all: it bridges what every provider above already declared.
    new ContainerLifecycleServiceProvider(),
  )
  return providers
}

export { indexWorkspaceGraph } from './indexing'
