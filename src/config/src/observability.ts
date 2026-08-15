import { parseSeverity, type Severity } from '@xmled/observability'
import { defineConfig } from './define-config'
import { env } from './env'

/**
 * How much the system reports about itself.
 */
export interface ObservabilityConfig {
  /**
   * Least important severity that is written: `error`, `warning`, `info` or
   * `debug`. Anything less important is dropped before it reaches a driver.
   */
  readonly severity: Severity
  /**
   * Shape of the output: `console` for a person reading a terminal, `json` for
   * a collector.
   */
  readonly format: 'console' | 'json'
}

/**
 * Observability settings, read from the environment on access (ADR 018).
 */
export const observabilityConfig: ObservabilityConfig = defineConfig<ObservabilityConfig>({
  severity: () => parseSeverity(env('LOG_SEVERITY', 'info')),
  format: () => (env('LOG_FORMAT', 'console') === 'json' ? 'json' : 'console'),
})
