import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { createApplicationContainer } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import { EditorTokens } from '@xmled/editor'
import { defaultPreferences } from '@xmled/workspace'
import { buildEditorExtensions } from './extensions'

const WINDOW = '<root>\n  <item />\n  <item />\n</root>\n'

interface Reading {
  /** Presses a key the way a keyboard does, through the real keymap. */
  press(key: string): void
  /** Caret offset after whatever happened. */
  caret(): number
  /** Releases the view. */
  done(): void
}

/** Opens a real editor over the real extension set. */
async function reading(options: {
  partial: boolean
  onJump?: (fraction: number) => void
}): Promise<Reading> {
  const container = await createApplicationContainer(createInMemoryRuntime({ workspaceRoot: '/w' }))
  const host = document.createElement('div')
  document.body.append(host)
  const view = new EditorView({
    parent: host,
    state: EditorState.create({
      doc: WINDOW,
      selection: { anchor: 0 },
      extensions: buildEditorExtensions({
        editor: container.resolve(EditorTokens.Facade),
        documentId: 'doc',
        content: WINDOW,
        preferences: defaultPreferences,
        partial: options.partial,
        ...(options.onJump ? { onJump: options.onJump } : {}),
        onChange: () => undefined,
        onCaret: () => undefined,
      }),
    }),
  })
  return {
    press: (key: string) => {
      view.contentDOM.dispatchEvent(
        new KeyboardEvent('keydown', { key, ctrlKey: true, bubbles: true, cancelable: true }),
      )
    },
    caret: () => view.state.selection.main.head,
    done: () => {
      view.destroy()
      host.remove()
    },
  }
}

describe('going to the end of a document held a window at a time', () => {
  /*
   * The report: on a two-gigabyte file, Ctrl+End reached about thirteen and a
   * half thousand lines and stopped — one window in. CodeMirror's own command
   * is not wrong, it just means "the end of the text I have", and the text it
   * has is no longer the document.
   */
  it('asks for the end of the document rather than the end of the window', async () => {
    const asked: number[] = []
    const session = await reading({ partial: true, onJump: (fraction) => asked.push(fraction) })

    session.press('End')

    expect(asked).toEqual([1])
    session.done()
  })

  it('asks for the start of the document', async () => {
    const asked: number[] = []
    const session = await reading({ partial: true, onJump: (fraction) => asked.push(fraction) })

    session.press('Home')

    expect(asked).toEqual([0])
    session.done()
  })

  it('leaves the caret where it was, since the text is about to be replaced', async () => {
    const session = await reading({ partial: true, onJump: () => undefined })

    session.press('End')

    // Running CodeMirror's command as well would park the caret at the end of
    // the window the reader is leaving, and the window that arrives would put
    // them somewhere they never asked to be.
    expect(session.caret()).toBe(0)
    session.done()
  })

  it('keeps CodeMirror behaviour for a document held whole', async () => {
    const session = await reading({ partial: false })

    session.press('End')

    // Nothing to page: the end of the text really is the end of the document.
    expect(session.caret()).toBe(WINDOW.length)
    session.done()
  })
})
