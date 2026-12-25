/** Line breaks other than `\n` and `\r\n`: old Mac, and Unicode's own. */
const ODD_BREAK = /\r(?!\n)|[\u0085\u2028\u2029]/gu

/** Spaces that look like a space, or like nothing, and are neither to Markdown. */
const ODD_SPACE = /[\u00a0\u1680\u2000-\u200b\u202f\u205f\u2060\u3000\ufeff]/gu

/**
 * The start of a heading, quote, bullet or fence, odd spaces included.
 *
 * Ordered items are left out: `12.\u00a0May` at the start of a line is a date
 * someone kept together on purpose, not an item.
 */
const MARKER =
  /^[ \t\u00a0\u1680\u2000-\u200b\u202f\u205f\u2060\u3000\ufeff]*(?:#{1,6}(?!#)|[-*+](?=[\s\u200b\u2060])|>|`{3,}|~{3,})[\u00a0\u1680\u2000-\u200b\u202f\u205f\u2060\u3000\ufeff]*/gmu

/**
 * Reads a source the way its author sees it.
 *
 * Text pasted from a web page, a word processor or a chat carries characters
 * that look like a space or a line break and are not: `#` followed by a
 * non-breaking space is a heading to the person reading it and a paragraph to
 * Markdown. The ones that decide what a line *is* are read as the plain
 * character they pass for. Those inside a sentence are left alone.
 *
 * One character stands for one character, so every offset into the result is an
 * offset into the source.
 *
 * @param source - Text as stored.
 * @returns Text of the same length, with ordinary breaks and marker spacing.
 */
export function readableSource(source: string): string {
  return source.replace(ODD_BREAK, '\n').replace(MARKER, (marker) => marker.replace(ODD_SPACE, ' '))
}
