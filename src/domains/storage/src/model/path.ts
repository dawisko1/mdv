/** Separator every path in the domain is expressed with. */
const SEPARATOR = '/'

/**
 * Normalises a path to the domain's own form.
 *
 * The domain works in forward slashes whatever the platform writes, because a
 * rule like "a folder cannot be moved into itself" has to be decidable without
 * asking the operating system what a path means.
 *
 * @param path - Path in any platform's form.
 * @returns The path with forward slashes and no trailing separator.
 */
export function normalisePath(path: string): string {
  const forward = path.replace(/\\/g, SEPARATOR)
  return forward.length > 1 && forward.endsWith(SEPARATOR) ? forward.slice(0, -1) : forward
}

/**
 * Reads the last segment of a path.
 *
 * @param path - Path to read.
 * @returns The base name, empty for a root.
 */
export function baseName(path: string): string {
  const segments = normalisePath(path).split(SEPARATOR)
  return segments[segments.length - 1] ?? ''
}

/**
 * Reads the folder containing a path.
 *
 * @param path - Path to read.
 * @returns The parent path, or the path itself when it has no parent.
 */
export function parentOf(path: string): string {
  const normalised = normalisePath(path)
  const cut = normalised.lastIndexOf(SEPARATOR)
  return cut <= 0 ? normalised : normalised.slice(0, cut)
}

/**
 * Joins a folder and a name.
 *
 * @param folder - Containing folder.
 * @param name - Name to append.
 * @returns The joined path.
 */
export function joinPath(folder: string, name: string): string {
  const normalised = normalisePath(folder)
  return normalised.endsWith(SEPARATOR)
    ? `${normalised}${name}`
    : `${normalised}${SEPARATOR}${name}`
}

/**
 * Tests whether one path lies inside another.
 *
 * @param ancestor - Folder that may contain the other.
 * @param candidate - Path to test.
 * @returns True when `candidate` is `ancestor` or sits below it.
 */
export function contains(ancestor: string, candidate: string): boolean {
  const from = normalisePath(ancestor)
  const to = normalisePath(candidate)
  return to === from || to.startsWith(`${from}${SEPARATOR}`)
}

/**
 * Replaces the leading folder of a path.
 *
 * @param path - Path to rewrite.
 * @param from - Folder the path currently sits in.
 * @param to - Folder it should sit in instead.
 * @returns The rewritten path, unchanged when it was not below `from`.
 */
export function rebase(path: string, from: string, to: string): string {
  const normalised = normalisePath(path)
  if (!contains(from, normalised)) {
    return normalised
  }
  return normalisePath(to) + normalised.slice(normalisePath(from).length)
}
