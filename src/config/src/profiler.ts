import type { ProfilingSettings } from '@xmled/observability'
import { defineConfig } from './define-config'
import { env, envBoolean, envNumber } from './env'

/**
 * Whether the product profiles itself, and where the result lands.
 */
export interface ProfilerConfig {
  /**
   * True to collect every `measure` span. Off by default: profiling holds
   * spans in memory and writes a file, neither of which a normal run wants.
   */
  readonly enabled: boolean
  /**
   * Where the profile is written, relative to the working directory. The
   * format is Trace Event JSON, which `chrome://tracing` and Perfetto open
   * directly.
   */
  readonly file: string
  /** Spans buffered before a write. */
  readonly bufferSize: number
}

/**
 * Profiler settings, read from the environment on access (ADR 018).
 */
export const profilerConfig: ProfilerConfig = defineConfig<ProfilerConfig>({
  enabled: () => envBoolean('PROFILER_ENABLE', false),
  file: () => env('PROFILER_FILE', 'profile.trace.json'),
  bufferSize: () => envNumber('PROFILER_BUFFER', 256),
})

/**
 * Reads the settings the observability package expects.
 *
 * @returns The collection settings, resolved at the moment of the call.
 */
export function profilingSettings(): ProfilingSettings {
  return { enabled: profilerConfig.enabled, bufferSize: profilerConfig.bufferSize }
}
