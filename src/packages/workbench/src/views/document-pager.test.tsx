import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createApplicationContainer } from '@xmled/app-config'
import { createInMemoryRuntime } from '@xmled/fakes'
import { LARGE_DOCUMENT_BYTES } from '@xmled/editor'
import { WorkspaceTokens, type WorkspaceFacade } from '@xmled/workspace'
import { ContainerProvider } from '@xmled/workbench'
import { DocumentPager } from './document-pager'

/**
 * A document past the threshold, with a tail nothing else in it resembles.
 *
 * Filler alone would let "the end is showing" pass on any window at all, every
 * line of filler being identical to every other.
 */
const HUGE = `<root>\n${'<line n="0">text</line>\n'.repeat(
  Math.ceil((LARGE_DOCUMENT_BYTES + 400_000) / 24),
)}<tail marker="the-very-end" />\n</root>\n`

interface Paging {
  /** Facade the pager drives. */
  readonly workspace: WorkspaceFacade
  /** Document being paged. */
  readonly documentId: string
  /** Re-renders the pager against whatever window is now held. */
  rerender(): void
}

/** Opens the large document and renders a pager over the window it got. */
async function paging(): Promise<Paging> {
  const runtime = createInMemoryRuntime({
    documents: { '/w/huge.xml': HUGE },
    workspaceRoot: '/w',
  })
  const container = await createApplicationContainer(runtime)
  const workspace = container.resolve(WorkspaceTokens.Facade)
  await workspace.boot('/w')
  const tab = await workspace.openPath('/w/huge.xml')
  const documentId = tab!.documentId
  const paint = (): JSX.Element => (
    <ContainerProvider container={container}>
      <DocumentPager
        documentId={documentId}
        window={workspace.state.buffers[documentId]!.window!}
      />
    </ContainerProvider>
  )
  const view = render(paint())
  return { workspace, documentId, rerender: () => view.rerender(paint()) }
}

/** The window the workspace is currently holding. */
function held(session: Paging): { start: number; end: number; totalBytes: number } {
  return session.workspace.state.buffers[session.documentId]!.window!
}

describe('paging a document the editor cannot hold', () => {
  it('says which window of how many is showing', async () => {
    const session = await paging()

    // The scrollbar beside it says the reader is at the bottom of the file, and
    // on the first window of a large one it is describing the wrong thing.
    expect(screen.getByTestId('document-position')).toHaveTextContent(/^1 \/ \d+/)
    expect(held(session).start).toBe(0)
  })

  it('says where in the document the reader is', async () => {
    await paging()

    expect(screen.getByTestId('document-position')).toHaveTextContent('of 8.4 MB')
  })

  /*
   * The report: Ctrl+End reached about thirteen and a half thousand lines and
   * stopped — the end of the window, not the end of the file.
   */
  it('reaches the end of the document', async () => {
    const session = await paging()

    await userEvent.click(screen.getByLabelText('Last window'))

    await waitFor(() => expect(held(session).end).toBe(HUGE.length))
    expect(session.workspace.state.buffers[session.documentId]!.content).toContain(
      'marker="the-very-end"',
    )
  })

  it('comes back to the start', async () => {
    const session = await paging()

    await userEvent.click(screen.getByLabelText('Last window'))
    await waitFor(() => expect(held(session).end).toBe(HUGE.length))
    session.rerender()
    await userEvent.click(screen.getByLabelText('First window'))

    await waitFor(() => expect(held(session).start).toBe(0))
  })

  it('steps one window at a time', async () => {
    const session = await paging()

    await userEvent.click(screen.getByLabelText('Next window'))

    // Far enough to be somewhere new, near enough to be the next window and not
    // a jump into the middle of the file.
    await waitFor(() => expect(held(session).start).toBeGreaterThan(0))
    expect(held(session).end).toBeLessThan(HUGE.length)
    session.rerender()
    expect(screen.getByTestId('document-position')).toHaveTextContent(/^2 \/ /)
  })

  it('cannot go back from the first window', async () => {
    await paging()

    expect(screen.getByLabelText('Previous window')).toBeDisabled()
    expect(screen.getByLabelText('First window')).toBeDisabled()
  })

  it('cannot go on from the last', async () => {
    const session = await paging()

    await userEvent.click(screen.getByLabelText('Last window'))
    await waitFor(() => expect(held(session).end).toBe(HUGE.length))
    session.rerender()

    expect(screen.getByLabelText('Next window')).toBeDisabled()
    expect(screen.getByLabelText('Last window')).toBeDisabled()
  })
})
