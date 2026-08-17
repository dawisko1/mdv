import { loadEnvironment } from './environment-file'
import { BROWSER_ENVIRONMENT } from './env'

/**
 * Settings a browser bundle is allowed to see.
 *
 * An allowlist rather than a filter, and the reason is security rather than
 * tidiness: `.env` also holds the signing secret, the database password and the
 * token pepper. Shipping the environment wholesale into a bundle would publish
 * all of it to anyone who opens the developer tools, so a name reaches the
 * browser only by being written here.
 *
 * Everything listed is a deployment preference, not a credential.
 */
export const BROWSER_SAFE_KEYS: readonly string[] = [
  'APP_ENV',
  'NODE_ENV',
  'LOG_SEVERITY',
  'LOG_FORMAT',
  'PROFILER_ENABLE',
  'PROFILER_BUFFER',
  'PROFILER_FILE',
  'NOTIFY_EDGE',
  'WORKBENCH_EDGE_THRESHOLD',
  'INDEX_EXTENSIONS',
]

/**
 * Collects the browser-safe settings for a bundler to inject.
 *
 * Node-only: it reads `.env` from the file system, so it belongs in a build
 * script or a bundler config and never in application code. The result is
 * handed to a `define`, which is what puts the values where
 * {@link BROWSER_ENVIRONMENT} expects them (ADR 035).
 *
 * @param cwd - Directory the `.env` search starts from, upwards.
 * @returns The allowed names and their values, ready to serialise.
 */
export function browserEnvironment(cwd?: string): Record<string, string> {
  // Reads the cascade into `process.env` first; the real environment still wins
  // over a file, so a value set by CI or Compose is what gets injected.
  loadEnvironment(cwd === undefined ? {} : { cwd })
  const picked: Record<string, string> = {}
  for (const key of BROWSER_SAFE_KEYS) {
    const value = process.env[key]
    if (value !== undefined) {
      picked[key] = value
    }
  }
  return picked
}

/**
 * Builds the `define` entry a bundler needs.
 *
 * @param cwd - Directory the `.env` search starts from, upwards.
 * @returns One entry, keyed by the global the config layer reads.
 */
export function browserEnvironmentDefine(cwd?: string): Record<string, string> {
  return { [`globalThis.${BROWSER_ENVIRONMENT}`]: JSON.stringify(browserEnvironment(cwd)) }
}
