/**
 * Collapses every run of whitespace into a single space and trims the result.
 *
 * @param value - Text to normalize.
 * @returns The normalized text.
 */
export function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ').trim()
}

/**
 * Tests whether a string is empty or contains whitespace only.
 *
 * @param value - Text to test.
 * @returns True when the text carries no visible characters.
 */
export function isBlank(value: string): boolean {
  return value.trim().length === 0
}

/**
 * Converts a string to a kebab-case.
 *
 * @param value - Text to convert.
 * @returns The kebab-cased text.
 */
export function kebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[\s_]+/g, '-')
    .toLowerCase()
}

/** A line break as text files spell it. */
export type LineBreak = '\n' | '\r\n' | '\r'

/**
 * Finds the line break a text mostly uses.
 *
 * Mostly, because files mix them: an editor on one system, a script on another.
 *
 * @param text - Text to read.
 * @returns The most frequent break, Windows winning a tie, `\n` when there is none.
 */
export function lineBreakOf(text: string): LineBreak {
  const counts = { '\r\n': 0, '\n': 0, '\r': 0 }
  for (const [found] of text.matchAll(/\r\n?|\n/gu)) {
    counts[found as LineBreak] += 1
  }
  const order: readonly LineBreak[] = ['\r\n', '\n', '\r']
  const most = Math.max(...Object.values(counts))
  return most === 0 ? '\n' : (order.find((ending) => counts[ending] === most) ?? '\n')
}

/**
 * Escapes the five characters that carry markup meaning in XML text nodes.
 *
 * @param value - Text to escape.
 * @returns The escaped text.
 */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/**
 * Computes the Levenshtein distance between two words, capped for speed.
 *
 * @param left - First word.
 * @param right - Second word.
 * @param max - Distance above which the computation stops early.
 * @returns The edit distance, or `max + 1` when the cap was exceeded.
 */
export function editDistance(left: string, right: string, max = 3): number {
  if (Math.abs(left.length - right.length) > max) {
    return max + 1
  }
  let previous = Array.from({ length: right.length + 1 }, (_, index) => index)
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i, ...new Array<number>(right.length).fill(0)]
    let rowMinimum = i
    for (let j = 1; j <= right.length; j += 1) {
      const substitution = (previous[j - 1] ?? 0) + (left[i - 1] === right[j - 1] ? 0 : 1)
      const deletion = (previous[j] ?? 0) + 1
      const insertion = (current[j - 1] ?? 0) + 1
      const best = Math.min(substitution, deletion, insertion)
      current[j] = best
      rowMinimum = Math.min(rowMinimum, best)
    }
    if (rowMinimum > max) {
      return max + 1
    }
    previous = current
  }
  return previous[right.length] ?? max + 1
}

/**
 * Repeats a single indentation unit.
 *
 * @param level - Nesting depth.
 * @param unit - Text used for one level of indentation.
 * @returns The indentation prefix for the given level.
 */
export function indentOf(level: number, unit: string): string {
  return unit.repeat(Math.max(0, level))
}
