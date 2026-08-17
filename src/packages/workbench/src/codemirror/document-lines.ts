import type { Extension } from '@codemirror/state'
import { lineNumbers } from '@codemirror/view'

/**
 * Numbers the gutter from where the held text actually starts.
 *
 * CodeMirror numbers the document it has, and for a windowed file the document
 * it has begins wherever the window does — so the gutter read `1` beside line
 * four million. It is the one number on screen that says where you are, and it
 * said the wrong thing with complete confidence.
 *
 * When the line count has not reached this far into the file the number is not
 * known, and the gutter says so with a dash rather than showing a count from
 * the window that would look exactly like an answer (ADR 036).
 *
 * @param firstLine - Document line the held text begins on, absent when the
 * count has not reached it and undefined for a document held whole.
 * @param partial - True when the editor holds a window of a larger document.
 * @returns The line number gutter.
 */
export function documentLineNumbers(firstLine: number | undefined, partial: boolean): Extension {
  if (!partial) {
    return lineNumbers()
  }
  if (firstLine === undefined) {
    return lineNumbers({ formatNumber: () => '–' })
  }
  return lineNumbers({ formatNumber: (line) => String(line + firstLine - 1) })
}
