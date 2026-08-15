/**
 * Reads the process environment at the moment of the call.
 *
 * Capturing the object once would freeze the values a module saw when it was
 * first imported, which is the bug that made `.env` look ignored: anything
 * loaded afterwards was invisible. Browsers have no `process`, hence the
 * guard.
 *
 * @returns The current environment, or an empty one outside Node.
 */
function source(): Readonly<Record<string, string | undefined>> {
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
