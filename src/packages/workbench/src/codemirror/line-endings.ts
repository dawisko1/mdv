import { EditorState, type Extension } from '@codemirror/state'

/** A document written with Windows line endings. */
const CRLF = '\r\n'

/**
 * Reads the line ending a document actually uses.
 *
 * CodeMirror splits on any of `\n`, `\r\n` and `\r`, and joins with `\n` unless
 * told otherwise. Left alone it therefore hands back a document that differs
 * from the one it was given, and a file written on Windows was marked modified
 * the instant it opened — before anyone had touched it. Saving one would have
 * rewritten every line ending in the file, which for a document held a window
 * at a time is a delta the size of the window (ADR 034).
 *
 * @param text - Document text as it was read from storage.
 * @returns The separator to configure the editor with.
 */
export function lineEndingOf(text: string): string {
  return text.includes(CRLF) ? CRLF : '\n'
}

/**
 * Configures the editor to keep a document's own line endings.
 *
 * @param text - Document text as it was read from storage.
 * @returns The extension pinning the separator.
 */
export function keepLineEndings(text: string): Extension {
  return EditorState.lineSeparator.of(lineEndingOf(text))
}

/**
 * Reads the document back exactly as it should be stored.
 *
 * `doc.toString()` always joins with `\n`; this joins with whatever the
 * document uses, so text that goes in comes back out unchanged.
 *
 * @param state - Editor state to read.
 * @returns The document text.
 */
export function textOf(state: EditorState): string {
  return state.doc.sliceString(0, state.doc.length, state.lineBreak)
}

/**
 * Turns a position in the stored text into a position in the editor.
 *
 * CodeMirror counts a line break as one character however many the file spends
 * on it, so on a Windows document its offsets run behind the text's by one per
 * line. Everything outside the editor — the workspace's caret, the outline, a
 * search result, the window a large document is read in — counts the text as it
 * is stored, and handing one of those offsets straight to the editor addresses
 * the wrong place, or past the end of a long enough document.
 *
 * @param state - Editor state the offset is for.
 * @param at - Offset into the text as {@link textOf} returns it.
 * @returns The equivalent offset in the editor, inside the document.
 */
export function editorOffsetOf(state: EditorState, at: number): number {
  const wanted = Math.max(0, at)
  const perLine = state.lineBreak.length - 1
  if (perLine === 0) {
    return Math.min(wanted, state.doc.length)
  }
  const line = lineContaining(state, wanted, perLine)
  const column = wanted - (line.from + (line.number - 1) * perLine)
  // Clamped to the line: an offset landing inside a line break itself has no
  // position in the editor, and the start of the break is the nearer of the two.
  return Math.min(line.to, line.from + Math.max(0, column))
}

/**
 * Turns a position in the editor into a position in the stored text.
 *
 * The inverse of {@link editorOffsetOf}, and needed wherever an offset leaves
 * the editor: a caret reported back to the workspace is compared against text
 * the workspace holds, not against the editor's document.
 *
 * @param state - Editor state the offset came from.
 * @param at - Offset in the editor.
 * @returns The equivalent offset into the text as {@link textOf} returns it.
 */
export function textOffsetOf(state: EditorState, at: number): number {
  const inside = Math.min(Math.max(0, at), state.doc.length)
  const perLine = state.lineBreak.length - 1
  return perLine === 0 ? inside : inside + (state.doc.lineAt(inside).number - 1) * perLine
}

/**
 * Finds the line a text offset falls on.
 *
 * Searched rather than calculated: lines are not a fixed length, so the only
 * way from a text offset to a line is to look for the last line whose own text
 * offset has not passed it.
 *
 * @param state - Editor state to search.
 * @param at - Offset into the stored text.
 * @param perLine - Extra characters each line break spends in the text.
 * @returns The line containing that offset.
 */
function lineContaining(
  state: EditorState,
  at: number,
  perLine: number,
): { from: number; to: number; number: number } {
  let low = 1
  let high = state.doc.lines
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (state.doc.line(middle).from + (middle - 1) * perLine <= at) {
      low = middle
    } else {
      high = middle - 1
    }
  }
  return state.doc.line(low)
}
