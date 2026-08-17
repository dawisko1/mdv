/**
 * Name the browser-safe settings are published under.
 *
 * A bundler cannot rewrite `process.env[key]` when the key is a variable, which
 * is what made every setting look ignored in the browser: the guard found no
 * `process`, returned nothing, and each config fell back to its default in
 * silence. A named global is something a bundler *can* fill, so it is what the
 * browser builds fill (ADR 035).
 */
export const BROWSER_ENVIRONMENT = '__XMLED_ENV__'

/**
 * Reads the environment at the moment of the call.
 *
 * Capturing the object once would freeze the values a module saw when it was
 * first imported, which is a related bug: anything loaded afterwards was
 * invisible. The injected settings are consulted first, because a browser has
 * no `process` at all and a Node host that also injects them meant to.
 *
 * @returns The current environment, or an empty one when there is none.
 */
function source(): Readonly<Record<string, string | undefined>> {
  const injected = (globalThis as Record<string, unknown>)[BROWSER_ENVIRONMENT]
  if (typeof injected === 'object' && injected !== null) {
    return injected as Readonly<Record<string, string | undefined>>
  }
  return typeof process !== 'undefined' && process.env ? process.env : {}
}

/**
 * Reads a secret or environment-specific value.
 *
 * This is the only module allowed to touch `process.env`; every other module
 * receives typed settings from the config objects built on top of it.
 *
 * @param key - Name of the variable.
 * @param fallback - Value used when the variable is unset.
 * @returns The value, or the fallback.
 */
export function env(key: string, fallback = ''): string {
  return source()[key] ?? fallback
}

/**
 * Reads a numeric environment value.
 *
 * @param key - Name of the variable.
 * @param fallback - Value used when the variable is unset or not a number.
 * @returns The parsed number, or the fallback.
 */
export function envNumber(key: string, fallback: number): number {
  const parsed = Number(source()[key])
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Reads a boolean environment value.
 *
 * @param key - Name of the variable.
 * @param fallback - Value used when the variable is unset.
 * @returns The parsed flag, or the fallback.
 */
export function envBoolean(key: string, fallback: boolean): boolean {
  const value = source()[key]
  return value === undefined ? fallback : value === 'true' || value === '1'
}

/**
 * Reads a comma-separated list.
 *
 * @param key - Name of the variable.
 * @param fallback - Value used when the variable is unset.
 * @returns The parsed entries, trimmed.
 */
export function envList(key: string, fallback: readonly string[] = []): string[] {
  const value = source()[key]
  return value === undefined
    ? [...fallback]
    : value
        .split(',')
        .map((entry) => entry.trim())
        .filter((entry) => entry.length > 0)
}
