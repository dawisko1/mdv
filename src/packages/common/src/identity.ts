let counter = 0

/**
 * Generates a process-unique identifier with a readable prefix.
 *
 * @param prefix - Short label describing what the identifier names are.
 * @returns The generated identifier.
 */
export function uid(prefix = 'id'): string {
  counter += 1
  const random = Math.random().toString(36).slice(2, 8)
  return `${prefix}-${counter.toString(36)}${random}`
}

/**
 * Derives a stable, filesystem-friendly identifier from a path.
 *
 * @param path - Absolute or workspace-relative path.
 * @returns The derived document identifier.
 */
export function documentIdFromPath(path: string): string {
  const normalised = path.replace(/\\/g, '/').replace(/^\.?\//, '')
  return normalised.replace(/\.(?:md|markdown)$/i, '')
}
