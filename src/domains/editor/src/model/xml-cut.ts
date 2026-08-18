/**
 * Finds the last place a piece of XML can be cut without breaking it.
 *
 * A pass over a large document reads bytes, and bytes do not respect markup. Cut
 * at an arbitrary offset and a piece ends `<meta enabled="true" category="mumbo`
 * — which is not a document with a problem in it, it is half a tag. The parser
 * dutifully reported an unterminated tag at every chunk boundary, and those
 * reports were indistinguishable from real ones (ADR 040).
 *
 * A cut is safe in exactly one place: **just after a complete construct** — a
 * tag, a comment, a CDATA section, a processing instruction. Both sides are then
 * whole markup, and every text node lands intact in one piece or the other.
 *
 * Cutting on whitespace inside character data is tempting and wrong. It keeps
 * the *markup* valid, so the parser stops complaining, and then the prose rules
 * start: a piece beginning `amet, consectetur adipiscing elit.` is a sentence
 * that starts in lower case, reported at a position where the document reads
 * perfectly well. Structural validity is not the whole of correctness — a piece
 * has to be something the document actually says (ADR 040).
 *
 * The unsafe places are the ones a naive scan falls into: inside a quoted
 * attribute value that contains `>`, inside a comment that contains `<`, inside
 * CDATA that contains anything at all.
 *
 * @param text - Piece of XML to find a cut point in.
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
 * Finds the first place a piece of XML can be cut, scanning forward.
 *
 * The mirror of {@link safeCutOf}. A sweep working from the end of a file trims
 * the *front* of each piece, because that is the edge the previous read meets.
 *
 * @param text - Piece of XML to find a cut point in.
 * @returns The earliest safe cut, or -1 when the piece has none.
 */
export function firstSafeCutOf(text: string): number {
  for (const cut of safeCuts(text)) {
    return cut
  }
  return -1
}

/**
 * Every offset a piece may be cut at, in order.
 *
 * One scan, shared by both ends: the rules for what is safe do not depend on
 * which direction the caller cares about, and stating them twice is how the two
 * would drift apart.
 *
 * @param text - Piece of XML to scan.
 * @returns Each safe cut offset, ascending.
 */
function* safeCuts(text: string): Generator<number> {
  let at = 0
  while (at < text.length) {
    if (text[at] !== '<') {
      // Character data, which is never cut: a text node split in half is prose
      // the document does not contain, and the language rules read it as such.
      at += 1
      continue
    }
    const end = endOfConstruct(text, at)
    if (end === -1) {
      // The construct runs past the end of the piece. Everything from here on
      // belongs to the next piece.
      return
    }
    yield end
    at = end
  }
}

/**
 * Finds the end of the markup construct beginning at an offset.
 *
 * @param text - Text being scanned.
 * @param start - Offset of the `<` opening the construct.
 * @returns The offset just past it, or -1 when it does not finish in this text.
 */
function endOfConstruct(text: string, start: number): number {
  if (text.startsWith('<!--', start)) {
    return after(text.indexOf('-->', start + 4), 3)
  }
  if (text.startsWith('<![CDATA[', start)) {
    return after(text.indexOf(']]>', start + 9), 3)
  }
  if (text.startsWith('<?', start)) {
    return after(text.indexOf('?>', start + 2), 2)
  }
  return endOfTag(text, start)
}

/**
 * Finds the `>` closing a tag, ignoring any inside a quoted value.
 *
 * `<item title="a > b" />` closes at the last `>`, not the first. Scanning for
 * the first is the mistake that makes a cut land inside a tag whose attributes
 * happen to contain markup characters.
 *
 * @param text - Text being scanned.
 * @param start - Offset of the `<` opening the tag.
 * @returns The offset just past the tag, or -1 when it does not close here.
 */
function endOfTag(text: string, start: number): number {
  let quote = ''
  for (let at = start + 1; at < text.length; at += 1) {
    const character = text[at] ?? ''
    if (quote) {
      if (character === quote) {
        quote = ''
      }
      continue
    }
    if (character === '"' || character === "'") {
      quote = character
      continue
    }
    if (character === '>') {
      return at + 1
    }
  }
  return -1
}

/** The offset just past a terminator, or -1 when it was not found. */
function after(found: number, length: number): number {
  return found === -1 ? -1 : found + length
}
