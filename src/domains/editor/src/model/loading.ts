/**
 * How a document's text is brought into the editor.
 *
 * Not a mode the user picks and not a feature that can be switched off: it is
 * the editor's answer to "can this reasonably be held in memory?", and the
 * answer for a two-gigabyte file is no however anyone feels about it (ADR 034).
 */
export type LoadingStrategy =
  /** Read the document whole, as everything under the threshold is. */
  | 'whole'
  /** Read a window of it, and move the window as the reader moves. */
  | 'windowed'

/**
 * Beyond this many bytes a document is read in windows.
 *
 * Chosen well below what a tab can actually hold: the cost of a large document
 * is not only the string but the parse tree, the syntax highlighting and the
 * undo history built on top of it, each a multiple of the text.
 */
export const LARGE_DOCUMENT_BYTES = 8 * 1024 * 1024

/** How much of a large document is held at once. */
export const WINDOW_BYTES = 512 * 1024

/**
 * How much is kept either side of the window before it is moved again.
 *
 * Without a margin the window would be rebuilt on every scroll near an edge;
 * with one, ordinary reading stays inside what is already loaded.
 */
export const WINDOW_MARGIN_BYTES = 64 * 1024

/**
 * Decides how to open a document.
 *
 * @param bytes - Size of the document.
 * @param supportsRanges - Whether the storage can serve part of a file.
 * @returns The strategy to open it with.
 */
export function chooseStrategy(bytes: number, supportsRanges: boolean): LoadingStrategy {
  // A storage that cannot serve a range leaves no choice: the whole document is
  // the only thing it can give, and refusing to open it would be worse than
  // being slow.
  return supportsRanges && bytes > LARGE_DOCUMENT_BYTES ? 'windowed' : 'whole'
}

/**
 * Where in a document a held piece of text came from.
 *
 * Offsets are in bytes, because that is what the storage measures and what a
 * range read takes. Deliberately without the text: a document already carries
 * its text as `content`, and a second copy of half a megabyte would cost the
 * feature exactly what it exists to save.
 */
export interface DocumentSlice {
  /** Byte offset the held text begins at. */
  readonly start: number
  /** Byte offset just past it. */
  readonly end: number
  /** Size of the whole document. */
  readonly totalBytes: number
  /**
   * Number of the document's line that the held text starts on.
   *
   * The editor counts the lines it holds and starts at one, so without this the
   * gutter reads `1` beside line four million — the one number on screen that
   * says where you are, saying the wrong thing confidently. Absent when the
   * count has not reached this far, because no number is better than a wrong
   * one (ADR 036).
   */
  readonly firstLine?: number
}

/**
 * A piece of a document together with the text that was read.
 *
 * Held by whoever did the reading, because the text as it was read is the
 * baseline an edit is measured against; a document being edited no longer has
 * it, which is the point.
 */
export interface DocumentWindow extends DocumentSlice {
  /** Text of that range, in whole lines. */
  readonly text: string
}

/**
 * Reports whether a window already covers a position comfortably.
 *
 * @param window - Window currently loaded.
 * @param at - Byte offset the reader has moved to.
 * @returns True when the window need not move.
 */
export function covers(window: DocumentWindow, at: number): boolean {
  const atStart = window.start === 0
  const atEnd = window.end >= window.totalBytes
  return (
    at >= (atStart ? 0 : window.start + WINDOW_MARGIN_BYTES) &&
    at <= (atEnd ? window.totalBytes : window.end - WINDOW_MARGIN_BYTES)
  )
}

/**
 * Works out which byte range to read for a position.
 *
 * Centred on the position so that reading in either direction stays inside the
 * window, and clamped to the document so the ends behave like ends.
 *
 * @param at - Byte offset to centre on.
 * @param totalBytes - Size of the whole document.
 * @returns The range to ask the storage for.
 */
export function windowAround(
  at: number,
  totalBytes: number,
): { readonly start: number; readonly end: number } {
  if (totalBytes <= WINDOW_BYTES) {
    return { start: 0, end: totalBytes }
  }
  const half = Math.floor(WINDOW_BYTES / 2)
  const start = Math.min(Math.max(0, at - half), totalBytes - WINDOW_BYTES)
  return { start, end: start + WINDOW_BYTES }
}

/**
 * Length of text once encoded as UTF-8, which is what a window offset counts.
 *
 * Computed rather than delegated: `Buffer` is a Node built-in a domain may not
 * name, and `TextEncoder` is not everywhere this code runs. The arithmetic is
 * the definition of UTF-8 and does not change.
 *
 * @param text - Text to measure.
 * @returns Its length in bytes.
 */
export function byteLengthOf(text: string): number {
  let bytes = 0
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4
  }
  return bytes
}

/**
 * Turns a position in the held text into a position in the document.
 *
 * The editor counts characters from the start of what it holds; a window counts
 * bytes from the start of the file. Mixing the two is silent and wrong the
 * moment a document contains anything outside ASCII, so the conversion is
 * stated once and used everywhere.
 *
 * @param window - Window the text came from.
 * @param at - Character offset within the window's text.
 * @returns The byte offset of that position in the whole document.
 */
export function documentOffsetOf(window: DocumentWindow, at: number): number {
  return window.start + byteLengthOf(window.text.slice(0, Math.max(0, at)))
}

/**
 * Turns a position in the document into a position in the held text.
 *
 * The inverse of {@link documentOffsetOf}, and needed for the same reason in
 * the other direction: when the window moves, whoever was reading has to be put
 * back where they were looking, and "where they were" is a document position
 * while "where to put them" is an offset into new text.
 *
 * @param window - Window the text came from.
 * @param at - Byte offset in the whole document.
 * @returns The character offset of that position within the window's text.
 */
export function contentOffsetOf(window: DocumentWindow, at: number): number {
  const wanted = Math.min(Math.max(at, window.start), window.end) - window.start
  let bytes = 0
  let characters = 0
  for (const character of window.text) {
    if (bytes >= wanted) {
      return characters
    }
    bytes += byteLengthOf(character)
    characters += 1
  }
  return characters
}
