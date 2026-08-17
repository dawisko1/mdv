import { EditorState } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import { createApplicationContainer } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import { EditorTokens, type EditorFacade } from '@xmled/editor'
import { defaultPreferences } from '@xmled/workspace'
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
  /** Replaces a range, the way an edit reaches the editor. */
  replace(from: number, to: number, insert: string): void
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
    // Routed through `inputHandler` rather than dispatched: auto-closing and
    // self-closing are input handlers, so an edit that skips them proves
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
    replace: (from: number, to: number, insert: string) => {
      view.dispatch({ changes: { from, to, insert }, userEvent: 'input.type' })
    },
    done: () => {
      view.destroy()
      host.remove()
    },
  }
}

describe('renaming one end of a tag pair', () => {
  it('renames the closing tag when the opening tag is edited', async () => {
    const session = await editing('<section>text</section>')

    // `section` -> `chapter`: replacing the name in the opening tag only.
    session.replace(1, 8, 'chapter')

    expect(session.text()).toBe('<chapter>text</chapter>')
    session.done()
  })

  it('renames the opening tag when the closing tag is edited', async () => {
    const session = await editing('<section>text</section>')

    session.replace(15, 22, 'chapter')

    expect(session.text()).toBe('<chapter>text</chapter>')
    session.done()
  })

  it('follows a single character typed into a name', async () => {
    const session = await editing('<section>text</section>')

    session.replace(8, 8, 's')

    expect(session.text()).toBe('<sections>text</sections>')
    session.done()
  })

  it('leaves the pair alone while the name is empty mid-edit', async () => {
    const session = await editing('<section>text</section>')

    session.replace(1, 8, '')

    // Mirroring an empty name would break both tags at once; the counterpart
    // stays readable until the new name is actually a name.
    expect(session.text()).toBe('<>text</section>')
    session.done()
  })

  it('does not touch anything when text outside a tag changes', async () => {
    const session = await editing('<section>text</section>')

    session.replace(9, 13, 'other')

    expect(session.text()).toBe('<section>other</section>')
    session.done()
  })

  it('renames only the innermost pair', async () => {
    const session = await editing('<outer><inner>x</inner></outer>')

    session.replace(8, 13, 'child')

    expect(session.text()).toBe('<outer><child>x</child></outer>')
    session.done()
  })
})

describe('opening an element', () => {
  it('closes the element and leaves the caret between the tags', async () => {
    const session = await editing('<item|')

    session.type('>')

    expect(session.text()).toBe('<item></item>')
    expect(session.caret()).toBe('<item>'.length)
    session.done()
  })

  it('lets the next thing typed land inside the element', async () => {
    const session = await editing('<item|')

    session.type('>')
    session.type('x')

    expect(session.text()).toBe('<item>x</item>')
    session.done()
  })
})

describe('closing an element with a slash', () => {
  it('drops the closing tag that is no longer needed', async () => {
    const session = await editing('<root><item|></item></root>')

    session.type('/')

    expect(session.text()).toBe('<root><item/></root>')
    session.done()
  })
})
