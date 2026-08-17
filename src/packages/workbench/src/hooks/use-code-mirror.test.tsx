import { foldEffect, foldedRanges } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { render, waitFor } from '@testing-library/react'
import type { ReactElement } from 'react'
import { createApplicationContainer } from '@xmled/app-config'
import { EditorTokens, type EditorFacade } from '@xmled/editor'
import { createInMemoryRuntime } from '@xmled/fakes'
import { defaultPreferences } from '@xmled/workspace'
import { ContainerProvider } from '@xmled/workbench'
import { useCodeMirror } from './use-code-mirror'

/** A document long enough that a deep element is nowhere near the top. */
const LONG = `<guide>\n${'  <para>filler</para>\n'.repeat(400)}  <deep>target</deep>\n</guide>`

/** Offset of the element a click in the outline would aim at. */
const DEEP = LONG.indexOf('<deep>')

/**
 * One object, reused.
 *
 * The hook rebuilds the editor when its settings change, so a fresh object per
 * render would destroy and recreate the view every time — which is what the
 * workspace store avoids by holding one.
 */
const PREFERENCES = { ...defaultPreferences, languageCheck: false }

let mounted: EditorView | null = null

function Host({
  editor,
  caret,
  content,
  onCaret,
}: {
  readonly editor: EditorFacade
  readonly caret: number
  readonly content: string
  readonly onCaret?: (offset: number) => void
}): ReactElement {
  const host = useCodeMirror({
    documentId: 'guide',
    content,
    caret,
    editor,
    preferences: PREFERENCES,
    onChange: () => undefined,
    onCaret: (offset) => onCaret?.(offset),
  })
  return <div ref={host} />
}

interface Mounted {
  readonly view: EditorView
  /** Re-renders with a different caret, which is what the outline causes. */
  moveTo(caret: number): void
}

async function mount(
  caret: number,
  content: string = LONG,
  onCaret?: (offset: number) => void,
): Promise<Mounted> {
  const container = await createApplicationContainer(
    createInMemoryRuntime({ documents: { '/w/guide.xml': content }, workspaceRoot: '/w' }),
  )
  const editor = container.resolve(EditorTokens.Facade)
  const tree = (at: number): ReactElement => (
    <ContainerProvider container={container}>
      <Host editor={editor} caret={at} content={content} {...(onCaret ? { onCaret } : {})} />
    </ContainerProvider>
  )
  const { container: host, rerender } = render(tree(caret))
  await waitFor(() => expect(host.querySelector('.cm-editor')).not.toBeNull())
  const view = viewOf(host)
  mounted = view
  return { view, moveTo: (at: number) => rerender(tree(at)) }
}

/** Reads the EditorView back out of the DOM CodeMirror built. */
function viewOf(host: HTMLElement): EditorView {
  const found = EditorView.findFromDOM(host)
  if (!found) {
    throw new Error('the editor did not mount')
  }
  return found
}

/** Whether a folded range currently hides an offset. */
function covers(view: EditorView, at: number): boolean {
  let hidden = false
  foldedRanges(view.state).between(at, at, () => {
    hidden = true
  })
  return hidden
}

afterEach(() => {
  mounted?.destroy()
  mounted = null
})

describe('opening a document at a chosen position', () => {
  it('puts the caret where the caller asked, deep in a long document', async () => {
    const { view } = await mount(DEEP)

    // The outline hands over an offset; anything below the visible area used to
    // leave the viewport at the top, so the click looked as though it had done
    // nothing at all.
    expect(view.state.selection.main.head).toBe(DEEP)
  })

  it('follows the caret when the outline picks another element', async () => {
    const { view, moveTo } = await mount(0)

    moveTo(DEEP)

    await waitFor(() => expect(view.state.selection.main.head).toBe(DEEP))
  })

  it('opens a fold that would otherwise hide the element', async () => {
    const { view, moveTo } = await mount(0)
    const from = LONG.indexOf('<guide>') + '<guide>'.length
    view.dispatch({ effects: foldEffect.of({ from, to: LONG.length - '</guide>'.length }) })
    expect(covers(view, DEEP)).toBe(true)

    moveTo(DEEP)

    // Scrolling to a position inside a collapsed element reveals the collapsed
    // line, which is not the element that was asked for.
    await waitFor(() => expect(covers(view, DEEP)).toBe(false))
  })

  it('does not drag the caret back when the user moves it', async () => {
    const { view, moveTo } = await mount(DEEP)

    view.dispatch({ selection: { anchor: 5 } })
    moveTo(DEEP)

    // The editor reports every caret move back to the workspace, which comes
    // straight back as a prop; acting on it would fight the user for the caret.
    await waitFor(() => expect(view.state.selection.main.head).toBe(5))
  })
})

describe('opening a document written on Windows', () => {
  /** The same document, written the way the desktop found it on disk. */
  const WINDOWS = LONG.replace(/\n/g, '\r\n')
  /** Where the workspace remembers the caret: an offset into that text. */
  const END = WINDOWS.length

  /*
   * The report, from the desktop: opening the file threw
   * `RangeError: Selection points outside of document` out of `EditorSurface`.
   * A Windows line break costs two characters in the file and one in the
   * editor, so a caret restored from the end of a four-hundred-line document
   * pointed four hundred characters past the end of it.
   */
  it('opens at the end without pointing past it', async () => {
    const { view } = await mount(END, WINDOWS)

    expect(view.state.selection.main.head).toBe(view.state.doc.length)
  })

  it('opens at the element the outline asked for', async () => {
    const { view } = await mount(WINDOWS.indexOf('<deep>'), WINDOWS)

    // Not the raw offset: that one counts the file's line breaks. The character
    // it lands on is what makes it the same position.
    const at = view.state.selection.main.head
    expect(view.state.doc.sliceString(at, at + '<deep>'.length)).toBe('<deep>')
  })

  it('reports the caret back in the offsets the workspace uses', async () => {
    const seen: number[] = []
    const { view } = await mount(0, WINDOWS, (offset) => seen.push(offset))

    view.dispatch({ selection: { anchor: view.state.doc.length } })

    // The workspace compares this against the text it holds, and a document
    // read a window at a time turns it into a byte offset in the file — an
    // offset short by one per line would move the window to the wrong place.
    await waitFor(() => expect(seen.at(-1)).toBe(END))
  })
})
