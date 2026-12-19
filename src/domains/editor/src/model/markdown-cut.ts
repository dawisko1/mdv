/**
 * Finds the last place a piece of Markdown can be cut without breaking it.
 *
 * A pass over a large document reads bytes, and bytes do not respect blocks.
 * Cut at an arbitrary offset and a piece ends halfway through a sentence, or
 * halfway through a code block — and the rules then report a sentence starting
 * in lower case, or a fence that never closes, at a place where the document
 * reads perfectly well (ADR 040).
 *
 * A cut is safe in exactly one place: **just after a blank line that sits
 * outside a code block.** Both sides are then whole blocks, and every
 * paragraph, list item and fence lands intact in one piece or the other.
 *
 * Fences are counted from the start of the piece. The piece-cutting passes all
 * begin at a previous safe cut, which is outside a fence by construction, so
 * the count starts from a known state.
 *
 * @param text - Piece of Markdown to find a cut point in.
 * @returns The offset just past the last safe cut, or 0 when there is none.
 */
export function safeCutOf(text: string): number {
  let safe = 0
  for (const cut of safeCuts(text)) {
    safe = cut
  }
  return safe
}

/**
 * Finds the first place a piece of Markdown can be cut, scanning forward.
 *
 * The mirror of {@link safeCutOf}. A sweep working from the end of a file trims
 * the *front* of each piece, because that is the edge the previous read meets.
 * The front of such a piece has no known fence state, so the first blank line
 * is taken as it is: a sweep that corrects prose never edits inside a fence.
 *
 * @param text - Piece of Markdown to find a cut point in.
 * @returns The earliest safe cut, or -1 when the piece has none.
 */
export function firstSafeCutOf(text: string): number {
  for (const cut of safeCuts(text)) {
    return cut
  }
  return -1
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/u

/**
 * Every offset a piece may be cut at, in order.
 *
 * One scan, shared by both ends: the rules for what is safe do not depend on
 * which direction the caller cares about.
 *
 * @param text - Piece of Markdown to scan.
 * @returns Each safe cut offset, ascending.
 */
function* safeCuts(text: string): Generator<number> {
  let fence = ''
  let start = 0
  while (start < text.length) {
    const newline = text.indexOf('\n', start)
    if (newline < 0) {
      // The last line is unfinished: it belongs with whatever follows.
      return
    }
    const line = text.slice(start, newline)
    const marker = FENCE.exec(line)?.[1]
    if (marker && (fence === '' || (marker[0] === fence[0] && marker.length >= fence.length))) {
      fence = fence === '' ? marker : ''
    } else if (fence === '' && line.trim().length === 0) {
      yield newline + 1
    }
    start = newline + 1
  }
}
