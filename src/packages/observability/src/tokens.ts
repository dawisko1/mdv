import { token } from '@xmled/ioc'
import type { LogDriver, LoggingSettings, ProfileSink, TimeSource, TraceFactory } from './contracts'
import type { ProfilingSettings } from './model'
import type { Logger } from './facade/logger'
import type { Profiler } from './profiling/profiler'

/**
 * Abstractions the observability package publishes to the container.
 *
 * Every consumer resolves the logger through these — a package that imported a
 * concrete driver would tie the whole product to one platform, which is the
 * rule the container exists to keep (ADR 002).
 */
export const ObservabilityTokens = {
  /** The instrument every component writes through. */
  Logger: token<Logger>('observability.logger'),
  /** Where records go. */
  Driver: token<LogDriver>('observability.driver'),
  /** Clocks used for timestamps and durations. */
  Time: token<TimeSource>('observability.time'),
  /** Produces trace and span identifiers. */
  Traces: token<TraceFactory>('observability.traces'),
  /** Threshold, root scope and base context. */
  Settings: token<LoggingSettings>('observability.settings'),
  /** Collector every measured span is offered to. */
  Profiler: token<Profiler>('observability.profiler'),
  /** Where collected spans go. */
  ProfileSink: token<ProfileSink>('observability.profile-sink'),
  /** Whether profiling collects, and how much it buffers. */
  ProfilingSettings: token<ProfilingSettings>('observability.profiling-settings'),
} as const
