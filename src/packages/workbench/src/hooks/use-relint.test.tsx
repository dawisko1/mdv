import { render } from '@testing-library/react'
import { useRef, type ReactElement } from 'react'
import type { EditorView } from '@codemirror/view'
import { createApplicationContainer } from '@xmled/app-config'
import { EventTokens, Events } from '@xmled/events'
import { createInMemoryRuntime } from '@xmled/fakes'
import type { Container } from '@xmled/ioc'
import { ContainerProvider } from '@xmled/workbench'
import { useRelintOnWorkspaceChange } from './use-relint'

const relinted = jest.fn()

jest.mock('@codemirror/lint', () => ({
  ...jest.requireActual('@codemirror/lint'),
  forceLinting: (view: unknown) => relinted(view),
}))

/** An editor stand-in: the hook only ever hands it back to `forceLinting`. */
const EDITOR = { id: 'the-open-tab' } as unknown as EditorView

function Host({ editor }: { readonly editor: EditorView | null }): ReactElement {
  const view = useRef<EditorView | null>(editor)
  useRelintOnWorkspaceChange(view)
  return <div />
}

async function mount(
  editor: EditorView | null = EDITOR,
): Promise<{ readonly container: Container; readonly unmount: () => void }> {
  const container = await createApplicationContainer(
    createInMemoryRuntime({
      documents: { '/w/guide.xml': '<guide />', '/w/api.xml': '<api />' },
      workspaceRoot: '/w',
    }),
  )
  const { unmount } = render(
    <ContainerProvider container={container}>
      <Host editor={editor} />
    </ContainerProvider>,
  )
  return { container, unmount }
}

beforeEach(() => relinted.mockClear())

describe('re-linting when the workspace changes', () => {
  it('looks again once a file the document referred to exists', async () => {
    const { container } = await mount()

    container.resolve(EventTokens.Bus).publish(Events.NodeCreated, {
      node: { path: '/w/api.xml', name: 'api.xml', kind: 'file' },
    })

    // Every tab but the one being typed in kept its stale squiggle: CodeMirror
    // re-lints on its own changes, and a missing link is a fact about the
    // workspace, not about this document's text.
    expect(relinted).toHaveBeenCalledWith(EDITOR)
  })

  it('looks again once a file is removed, saved, or moved', async () => {
    const { container } = await mount()
    const bus = container.resolve(EventTokens.Bus)

    bus.publish(Events.NodeRemoved, { path: '/w/api.xml' })
    bus.publish(Events.DocumentSaved, {
      documentId: 'guide',
      path: '/w/guide.xml',
      content: '<guide />',
    })
    bus.publish(Events.NodeMoved, {
      node: { path: '/w/moved.xml', name: 'moved.xml', kind: 'file' },
      previousPath: '/w/guide.xml',
    })

    expect(relinted).toHaveBeenCalledTimes(3)
  })

  it('does nothing before the editor is mounted', async () => {
    const { container } = await mount(null)

    container.resolve(EventTokens.Bus).publish(Events.NodeRemoved, { path: '/w/api.xml' })

    expect(relinted).not.toHaveBeenCalled()
  })

  it('stops listening once the tab closes', async () => {
    const { container, unmount } = await mount()
    const bus = container.resolve(EventTokens.Bus)
    // A delta, not a count: the container has its own listeners on this event.
    const mounted = bus.subscriberCount(Events.NodeCreated)

    unmount()
    bus.publish(Events.NodeCreated, {
      node: { path: '/w/api.xml', name: 'api.xml', kind: 'file' },
    })

    // A closed tab must take its subscriptions with it, or a long session
    // accumulates a re-lint for every document ever opened.
    expect(bus.subscriberCount(Events.NodeCreated)).toBe(mounted - 1)
    expect(relinted).not.toHaveBeenCalled()
  })
})
