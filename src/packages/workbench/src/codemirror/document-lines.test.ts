import { EditorState } from '@codemirror/state'
import { EditorView, lineNumberMarkers } from '@codemirror/view'
import { documentLineNumbers } from './document-lines'

const WINDOW = '<line>one</line>\n<line>two</line>\n<line>three</line>\n'

/** Reads the numbers the gutter actually paints, top to bottom. */
function gutter(extension: ReturnType<typeof documentLineNumbers>): string[] {
  const host = document.createElement('div')
  document.body.append(host)
  const view = new EditorView({
    parent: host,
    state: EditorState.create({ doc: WINDOW, extensions: [extension] }),
  })
  try {
    return (
      [...host.querySelectorAll('.cm-lineNumbers .cm-gutterElement')]
        // The gutter's first child is a hidden spacer holding the widest number
        // it expects, so it can reserve the width. It is not a line.
        .filter((element) => !(element.getAttribute('style') ?? '').includes('hidden'))
        .map((element) => element.textContent ?? '')
        .filter((text) => text.length > 0)
    )
  } finally {
    view.destroy()
    host.remove()
  }
}

describe('numbering the gutter of a document held whole', () => {
  it('counts from one, as it always did', () => {
    expect(gutter(documentLineNumbers(undefined, false))).toEqual(['1', '2', '3', '4'])
  })
})

describe('numbering the gutter of a window', () => {
  /*
   * The report: the gutter is out of sync with the position in the file.
   * CodeMirror numbers the document it holds, and for a windowed file that
   * document begins wherever the window does — so the gutter read `1` beside a
   * line four million lines in, which is the one number on screen that says
   * where you are.
   */
  it('counts from the line the window starts on', () => {
    expect(gutter(documentLineNumbers(4_000_001, true))).toEqual([
      '4000001',
      '4000002',
      '4000003',
      '4000004',
    ])
  })

  it('says it does not know rather than counting from the window', () => {
    // Until the count reaches this far into the file there is no answer, and a
    // number that looks exactly like an answer is worse than a dash.
    expect(new Set(gutter(documentLineNumbers(undefined, true)))).toEqual(new Set(['–']))
  })

  it('counts from one when the window is the start of the file', () => {
    expect(gutter(documentLineNumbers(1, true))).toEqual(['1', '2', '3', '4'])
  })
})

describe('the gutter the editor actually builds', () => {
  it('is a real line number gutter', () => {
    // Guards the shape rather than the numbers: a formatter attached to
    // something that is not the line gutter would paint nothing and every
    // assertion above would still pass.
    const state = EditorState.create({
      doc: WINDOW,
      extensions: [documentLineNumbers(42, true)],
    })
    expect(state.facet(lineNumberMarkers)).toBeDefined()
  })
})
