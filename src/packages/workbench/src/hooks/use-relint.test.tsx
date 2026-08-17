import { render } from '@testing-library/react'
import { useRef, type ReactElement } from 'react'
import type { EditorView } from '@codemirror/view'
import { createApplicationContainer, indexWorkspaceGraph } from '@xmled/app-config'
import { EventTokens, Events } from '@xmled/events'
import { createInMemoryRuntime } from '@xmled/fakes'
import type { Container } from '@xmled/ioc'
import { LinkTokens } from '@xmled/link-viewer'
import { StorageTokens } from '@xmled/storage'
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
      documents: { '/w/guide.xml': '<guide><reference to="api" /></guide>' },
      workspaceRoot: '/w',
    }),
  )
  // Indexed before the tab mounts, as a real session is: the sweep emits, and
  // counting that emission as a re-lint would hide whether the later ones fire.
  await indexWorkspaceGraph(container, '/w')
  const { unmount } = render(
    <ContainerProvider container={container}>
      <Host editor={editor} />
    </ContainerProvider>,
  )
  return { container, unmount }
}

beforeEach(() => {
  relinted.mockReset()
})

describe('re-linting when the workspace changes', () => {
  it('looks again once the index has taken a new file into account', async () => {
    const { container } = await mount()
    const links = container.resolve(LinkTokens.Facade)
    const looks: string[][] = []
    relinted.mockImplementation(() => {
      looks.push(links.documentsIndexed().map((document) => document.path))
    })

    await container
      .resolve(StorageTokens.Facade)
      .create({ parentPath: '/w', name: 'api.xml', kind: 'file', contents: '<api />' })

    // The ordering is the whole fix. Indexing a created file is asynchronous,
    // so re-linting on the storage fact ran before the index had caught up and
    // re-read the same stale answer — the squiggle survived its own resolution.
    expect(looks.length).toBeGreaterThan(0)
    expect(looks[looks.length - 1]).toContain('/w/api.xml')
  })

  it('looks again once a document is saved, so every other tab agrees', async () => {
    const { container } = await mount()

    container.resolve(EventTokens.Bus).publish(Events.DocumentSaved, {
      documentId: 'guide',
      path: '/w/guide.xml',
      content: '<guide />',
    })

    expect(relinted).toHaveBeenCalledWith(EDITOR)
  })

  it('looks again once a file is removed', async () => {
    const { container } = await mount()

    await container.resolve(StorageTokens.Facade).remove({ path: '/w/guide.xml' }, 'file')

    expect(relinted).toHaveBeenCalledWith(EDITOR)
  })

  it('does nothing before the editor is mounted', async () => {
    const { container } = await mount(null)

    container.resolve(EventTokens.Bus).publish(Events.ReferencesIndexed, { indexed: 1 })

    expect(relinted).not.toHaveBeenCalled()
  })

  it('stops listening once the tab closes', async () => {
    const { container, unmount } = await mount()
    const bus = container.resolve(EventTokens.Bus)
    const mounted = bus.subscriberCount(Events.ReferencesIndexed)

    unmount()
    bus.publish(Events.ReferencesIndexed, { indexed: 1 })

    // A closed tab must take its subscriptions with it, or a long session
    // accumulates a re-lint for every document ever opened.
    expect(bus.subscriberCount(Events.ReferencesIndexed)).toBe(mounted - 1)
    expect(relinted).not.toHaveBeenCalled()
  })
})
