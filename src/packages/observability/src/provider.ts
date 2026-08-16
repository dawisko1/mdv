import type { MutableContainer, ServiceProvider } from '@xmled/ioc'
import type { LogDriver, LoggingSettings, ProfileSink, TimeSource, TraceFactory } from './contracts'
import { Logger } from './facade/logger'
import { ConsoleLogDriver } from './drivers/console-log-driver'
import { PlatformTimeSource, RandomTraceFactory } from './platform/time-source'
import { MemoryProfileSink } from './profiling/memory-profile-sink'
import { Profiler } from './profiling/profiler'
import { ObservabilityTokens } from './tokens'
import type { ProfilingSettings, Severity } from './model'

/**
 * What the host tells the observability package at boot.
 */
export interface ObservabilityProviderOptions {
  /** Least important severity that is written. */
  readonly severity: Severity
  /** Scope of the root logger, usually the name of the app. */
  readonly scope: string
  /** Context added to every record, such as the release or the environment. */
  readonly context?: Readonly<Record<string, unknown>>
  /** Where records go; a console by default. */
  readonly driver?: LogDriver
  /** Clocks; the platform's best by default. */
  readonly time?: TimeSource
  /** Identifier factory; random by default. */
  readonly traces?: TraceFactory
  /** Whether `measure` collects spans; off by default. */
  readonly profiling?: ProfilingSettings
  /** Where collected spans go; memory by default. */
  readonly profileSink?: ProfileSink
}

/**
 * Registers observability in the container.
 *
 * The driver is an option rather than an import: the server writes JSON to
 * stdout, a browser writes to the devtools console, a test keeps records in
 * memory, and none of that is visible to the code doing the logging.
 */
export class ObservabilityServiceProvider implements ServiceProvider {
  /** {@inheritDoc ServiceProvider.name} */
  public readonly name = 'observability'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: ObservabilityProviderOptions) {}

  /** {@inheritDoc ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.value<LoggingSettings>(ObservabilityTokens.Settings, {
      severity: this.options.severity,
      scope: this.options.scope,
      ...(this.options.context ? { context: this.options.context } : {}),
    })
    container.singleton(
      ObservabilityTokens.Driver,
      () => this.options.driver ?? new ConsoleLogDriver(),
    )
    container.singleton(
      ObservabilityTokens.Time,
      () => this.options.time ?? new PlatformTimeSource(),
    )
    container.singleton(
      ObservabilityTokens.Traces,
      () => this.options.traces ?? new RandomTraceFactory(),
    )
    this.registerProfiling(container)
    container.singleton(
      ObservabilityTokens.Logger,
      (c) =>
        new Logger(
          c.resolve(ObservabilityTokens.Driver),
          c.resolve(ObservabilityTokens.Time),
          c.resolve(ObservabilityTokens.Traces),
          c.resolve(ObservabilityTokens.Settings),
          undefined,
          c.resolve(ObservabilityTokens.Profiler),
        ),
    )
  }

  /**
   * Binds the profiler and where its spans go.
   *
   * The sink defaults to memory rather than to a file: turning profiling on
   * must not fail on a platform that has nowhere to write, and a host that can
   * write binds a file sink over this one.
   */
  private registerProfiling(container: MutableContainer): void {
    container.value<ProfilingSettings>(
      ObservabilityTokens.ProfilingSettings,
      this.options.profiling ?? { enabled: false },
    )
    container.singleton(
      ObservabilityTokens.ProfileSink,
      () => this.options.profileSink ?? new MemoryProfileSink(),
    )
    container.singleton(
      ObservabilityTokens.Profiler,
      (c) =>
        new Profiler(
          c.resolve(ObservabilityTokens.ProfileSink),
          c.resolve(ObservabilityTokens.ProfilingSettings),
        ),
    )
  }
}
