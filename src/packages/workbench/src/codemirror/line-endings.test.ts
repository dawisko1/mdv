import { EditorState } from '@codemirror/state'
import { editorOffsetOf, keepLineEndings, replaceText, textOf, textOffsetOf } from './line-endings'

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
})

/** A Unix file one Windows break got into, and an old Mac one. */
const MIXED = '# One\n\n**two**\r\n- three\n- four\r- five\n'

describe('a document that mixes its line endings', () => {
  /*
   * The report: opening some files broke headings and bold. One Windows break
   * made that spelling the only line break, and the rest of the file became a
   * single line.
   */
  it('still has all its lines', () => {
    expect(opened(MIXED).doc.lines).toBe(7)
    expect(opened(MIXED).doc.line(3).text).toBe('**two**')
  })

  it('returns exactly as it went in', () => {
    expect(roundTrip(MIXED)).toBe(MIXED)
  })

  it('keeps every break that was not touched when the text around it changes', () => {
    const edited = opened(MIXED).update({ changes: { from: 0, insert: 'new\n' } }).state

    expect(textOf(edited)).toBe(`new\n${MIXED}`)
  })

  it('forgets a break that was deleted', () => {
    const state = opened('a\nb\r\nc\nd')
    const edited = state.update({ changes: { from: 3, to: 4, insert: ' ' } }).state

    expect(textOf(edited)).toBe('a\nb c\nd')
  })

  it('takes the endings of a text that replaces it', () => {
    const state = opened(MIXED)

    expect(textOf(state.update(replaceText(state, CRLF)).state)).toBe(CRLF)
  })

  it('carries positions both ways', () => {
    const state = opened(MIXED)
    for (const word of ['One', 'two', 'three', 'four', 'five']) {
      const at = MIXED.indexOf(word)
      const inside = editorOffsetOf(state, at)
      expect(state.doc.sliceString(inside, inside + word.length)).toBe(word)
      expect(textOffsetOf(state, inside)).toBe(at)
    }
  })
})

describe('typing into a Windows document', () => {
  it('reads a plain line break as a line, and stores it the Windows way', () => {
    const edited = opened('- a\r\n').update({ changes: { from: 3, insert: '\n- b' } }).state

    expect(edited.doc.lines).toBe(3)
    expect(textOf(edited)).toBe('- a\r\n- b\r\n')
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
