/**
 * How important a record is.
 *
 * Four levels, deliberately: more invites debate about which to use, fewer
 * cannot separate "something broke" from "something is worth knowing".
 */
export type Severity = 'error' | 'warning' | 'info' | 'debug'

/**
 * Severities from most to least important.
 */
export const severities: readonly Severity[] = ['error', 'warning', 'info', 'debug']

/**
 * Rank of each severity; a lower rank is more important.
 */
const rank: Readonly<Record<Severity, number>> = {
  error: 0,
  warning: 1,
  info: 2,
  debug: 3,
}

/**
 * Tests whether a record passes the configured threshold.
 *
 * @param threshold - Least important severity that is written.
 * @param severity - Severity of the record.
 * @returns True when the record should be written.
 */
export function passes(threshold: Severity, severity: Severity): boolean {
  return rank[severity] <= rank[threshold]
}

/**
 * Reads a severity from configuration.
 *
 * @param value - Raw value, in any case.
 * @param fallback - Severity used when the value names none.
 * @returns The parsed severity.
 */
export function parseSeverity(value: string, fallback: Severity = 'info'): Severity {
  const normalised = value.trim().toLowerCase()
  const aliases: Readonly<Record<string, Severity>> = {
    error: 'error',
    err: 'error',
    warning: 'warning',
    warn: 'warning',
    info: 'info',
    information: 'info',
    debug: 'debug',
    verbose: 'debug',
  }
  return aliases[normalised] ?? fallback
}
