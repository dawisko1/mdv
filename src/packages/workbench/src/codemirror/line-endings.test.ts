import { EditorState } from '@codemirror/state'
import { editorOffsetOf, keepLineEndings, lineEndingOf, textOf, textOffsetOf } from './line-endings'

/** Opens a state the way the editor does. */
function opened(text: string): EditorState {
  return EditorState.create({ doc: text, extensions: [keepLineEndings(text)] })
}

/** Opens a state the way the editor does, and reads it back the same way. */
function roundTrip(text: string): string {
  return textOf(opened(text))
}

const CRLF = '<root>\r\n  <item />\r\n</root>\r\n'
const LF = '<root>\n  <item />\n</root>\n'

describe('reading a document back out of the editor', () => {
  /*
   * The report: a file opened in the desktop appeared modified the instant it
   * was opened, before anyone had touched it. CodeMirror splits on any line
   * ending and joins with `\n`, so a file written on Windows came back
   * different from the text that went in — every line ending changed.
   */
  it('returns a Windows document exactly as it went in', () => {
    expect(roundTrip(CRLF)).toBe(CRLF)
  })

  it('returns a Unix document exactly as it went in', () => {
    expect(roundTrip(LF)).toBe(LF)
  })

  it('would have differed without the separator', () => {
    // The defect itself, stated: this is what the editor used to hand back.
    expect(EditorState.create({ doc: CRLF }).doc.toString()).not.toBe(CRLF)
  })

  it('recognises which ending a document uses', () => {
    expect(lineEndingOf(CRLF)).toBe('\r\n')
    expect(lineEndingOf(LF)).toBe('\n')
    expect(lineEndingOf('no line endings at all')).toBe('\n')
  })

  it('keeps the endings of a document that mixes them', () => {
    // A file with any Windows ending is treated as a Windows file: rewriting
    // the majority is a smaller surprise than rewriting all of them, and the
    // editor never rewrites what the user did not touch.
    expect(lineEndingOf('<a />\r\n<b />\n')).toBe('\r\n')
  })
})

describe('carrying a position across the edge of the editor', () => {
  /*
   * The report, from the desktop: opening a document threw
   * `RangeError: Selection points outside of document`. Keeping the file's own
   * line endings had made the text longer than the editor's document — a
   * Windows break costs two characters in the file and one in the editor — so a
   * caret measured against the file could point past the end of the document it
   * was being applied to.
   */
  it('never points past the end of the document', () => {
    const state = opened(CRLF)

    // The end of the stored text, which is three characters beyond the end of
    // the editor's document: this is the offset that crashed.
    expect(editorOffsetOf(state, CRLF.length)).toBe(state.doc.length)
  })

  it('finds the same character the stored text does', () => {
    const state = opened(CRLF)
    for (let at = 0; at <= CRLF.length; at += 1) {
      const inEditor = editorOffsetOf(state, at)
      // Every offset that is not inside a line break addresses the same
      // character in both, which is the only thing that makes them the same
      // position.
      if (CRLF[at] !== '\r' && CRLF[at] !== '\n') {
        expect(state.doc.sliceString(inEditor, inEditor + 1)).toBe(CRLF[at] ?? '')
      }
    }
  })

  it('comes back to where it started', () => {
    const state = opened(CRLF)
    // The start and end of the text, and the first character of each line: the
    // positions a caret, an outline click or a search result actually lands on.
    for (const at of [0, 6, 8, 20, CRLF.length]) {
      expect(textOffsetOf(state, editorOffsetOf(state, at))).toBe(at)
    }
  })

  it('puts an offset inside a line break at the start of it', () => {
    const state = opened(CRLF)

    // The second half of a break is a position in the file with no position in
    // the editor. Rounding down keeps it on the line it belongs to.
    expect(editorOffsetOf(state, 7)).toBe(editorOffsetOf(state, 6))
  })

  it('leaves the offsets of a Unix document alone', () => {
    const state = opened(LF)
    for (const at of [0, 7, LF.length]) {
      expect(editorOffsetOf(state, at)).toBe(at)
      expect(textOffsetOf(state, at)).toBe(at)
    }
  })

  it('refuses an offset before the start', () => {
    expect(editorOffsetOf(opened(CRLF), -5)).toBe(0)
    expect(textOffsetOf(opened(CRLF), -5)).toBe(0)
  })
})
