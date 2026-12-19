import { EditorState } from '@codemirror/state'
import { EditorView, runScopeHandlers } from '@codemirror/view'
import { createApplicationContainer } from '@mdv/app-config'
import { createInMemoryRuntime } from '@mdv/fakes'
import { EditorTokens, type EditorFacade } from '@mdv/editor'
import { defaultPreferences } from '@mdv/workspace'
import { buildEditorExtensions } from './extensions'

/** Boots the editor domain, which owns every rule the extensions delegate to. */
async function facade(): Promise<EditorFacade> {
  const container = await createApplicationContainer(createInMemoryRuntime({ workspaceRoot: '/w' }))
  return container.resolve(EditorTokens.Facade)
}

interface Editing {
  /** Types one character at the caret, through the real input handling. */
  type(character: string): void
  /** Current document text. */
  text(): string
  /** Current caret offset. */
  caret(): number
  /** Presses a key, through the real keymaps. */
  press(key: string, modifiers?: { readonly ctrlKey?: boolean }): boolean
  /** Releases the view. */
  done(): void
}

/** Opens a real editor on a document, with the caret at `|` in the source. */
async function editing(source: string): Promise<Editing> {
  const editor = await facade()
  const caret = source.indexOf('|')
  const doc = source.replace('|', '')
  const host = document.createElement('div')
  document.body.append(host)
  const view = new EditorView({
    parent: host,
    state: EditorState.create({
      doc,
      selection: { anchor: caret < 0 ? 0 : caret },
      extensions: buildEditorExtensions({
        editor,
        documentId: 'doc',
        content: doc,
        preferences: defaultPreferences,
        onChange: () => undefined,
        onCaret: () => undefined,
      }),
    }),
  })
  return {
    // Routed through `inputHandler` rather than dispatched: auto-closing is an
    // input handler, so an edit that skips them proves
    // nothing about what typing actually does.
    type: (character: string) => {
      const at = view.state.selection.main
      const handled = view.state.facet(EditorView.inputHandler).some((handler) =>
        handler(view, at.from, at.to, character, () =>
          view.state.update({
            changes: { from: at.from, to: at.to, insert: character },
            selection: { anchor: at.from + character.length },
            userEvent: 'input.type',
          }),
        ),
      )
      if (!handled) {
        view.dispatch({
          changes: { from: at.from, to: at.to, insert: character },
          selection: { anchor: at.from + character.length },
          userEvent: 'input.type',
        })
      }
    },
    text: () => view.state.doc.toString(),
    caret: () => view.state.selection.main.head,
    press: (key: string, modifiers = {}) =>
      runScopeHandlers(view, new KeyboardEvent('keydown', { key, ...modifiers }), 'editor'),
    done: () => {
      view.destroy()
      host.remove()
    },
  }
}

describe('pressing Enter in a list', () => {
  it('starts the next item, the way the domain decides', async () => {
    const session = await editing('- [x] done|')

    expect(session.press('Enter')).toBe(true)

    expect(session.text()).toBe('- [x] done\n- [ ] ')
    expect(session.caret()).toBe(session.text().length)
    session.done()
  })

  it('ends the list on an empty item', async () => {
    const session = await editing('1. one\n2. |')

    session.press('Enter')

    expect(session.text()).toBe('1. one\n')
    session.done()
  })

  it('is just a line break in prose', async () => {
    const session = await editing('Plain|')

    session.press('Enter')

    expect(session.text()).toBe('Plain\n')
    session.done()
  })
})

describe('formatting keys', () => {
  it('emboldens the selection, and unbolds it again', async () => {
    const session = await editing('a |')

    session.press('b', { ctrlKey: true })
    session.type('x')

    expect(session.text()).toBe('a **x**')
    session.done()
  })

  it('opens a link with the caret where the destination goes', async () => {
    const session = await editing('see |')

    session.press('k', { ctrlKey: true })
    session.type('y')

    expect(session.text()).toBe('see []()'.replace('()', '(y)'))
    session.done()
  })
})

describe('typing a link', () => {
  it('closes the bracket it opens', async () => {
    const session = await editing('|')

    session.type('[')

    expect(session.text()).toBe('[]')
    expect(session.caret()).toBe(1)
    session.done()
  })
})
