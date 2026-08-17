import { Prec, type Extension } from '@codemirror/state'
import { keymap, type EditorView } from '@codemirror/view'

/**
 * Where in the document a jump lands, from zero to one.
 */
export type DocumentFraction = number

/**
 * Makes the document-wide movement keys address the document.
 *
 * CodeMirror's `cursorDocEnd` goes to the end of what the editor holds, which
 * for a document read a window at a time is the end of the window. On a
 * two-gigabyte file that is around thirteen thousand lines in — the key appears
 * to work, stops somewhere arbitrary, and gives no sign that anything is left.
 * The command is not wrong; it is answering a smaller question than the one
 * being asked.
 *
 * Bound above the default keymap rather than replacing it: the defaults stay
 * correct for every document held whole, and returning nothing when the editor
 * is not windowed leaves them in charge (ADR 034).
 *
 * @param partial - True when the editor holds a window of a larger document.
 * @param jump - Moves the window to a fraction of the document.
 * @returns The keymap, or nothing when the document is held whole.
 */
export function documentNavigation(
  partial: boolean,
  jump: ((fraction: DocumentFraction) => void) | undefined,
): Extension {
  if (!partial || !jump) {
    return []
  }
  return Prec.highest(
    keymap.of([
      { key: 'Mod-End', run: jumping(jump, 1), preventDefault: true },
      { key: 'Mod-Home', run: jumping(jump, 0), preventDefault: true },
    ]),
  )
}

/**
 * Gives the search key to the search that can see the whole document.
 *
 * CodeMirror's search panel is a good search of the text CodeMirror has. On a
 * windowed document that is half a megabyte of a much larger file, so it says
 * "no matches" about a document containing thousands — an answer indis-
 * tinguishable from the truth. The key is taken over rather than the panel left
 * to mislead (ADR 036).
 *
 * @param partial - True when the editor holds a window of a larger document.
 * @param open - Opens the search that walks the file.
 * @returns The keymap, or nothing when the document is held whole.
 */
export function documentSearchKey(partial: boolean, open: (() => void) | undefined): Extension {
  if (!partial || !open) {
    return []
  }
  return Prec.highest(
    keymap.of([
      {
        key: 'Mod-f',
        run: () => {
          open()
          return true
        },
        preventDefault: true,
      },
    ]),
  )
}

/**
 * Turns a jump to a fixed position into a CodeMirror command.
 *
 * @param jump - Moves the window.
 * @param fraction - Where in the document to move it to.
 * @returns A command that always reports the key as handled.
 */
function jumping(
  jump: (fraction: DocumentFraction) => void,
  fraction: DocumentFraction,
): (view: EditorView) => boolean {
  return () => {
    jump(fraction)
    // Always handled: falling through would run `cursorDocEnd` as well and
    // leave the caret at the end of the window the reader is about to leave.
    return true
  }
}
