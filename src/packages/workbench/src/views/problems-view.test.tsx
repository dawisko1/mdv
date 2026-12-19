import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createApplicationContainer, indexWorkspaceGraph } from '@mdv/app-config'
import { createInMemoryRuntime } from '@mdv/fakes'
import { WorkspaceTokens } from '@mdv/workspace'
import { ContainerProvider } from '@mdv/workbench'
import { ProblemsView } from './problems-view'

/*
 * Two documents with something wrong in each. The broken reference is the one
 * finding the editor deliberately never fixes on its own — it cannot know which
 * document was meant — so it is also the one that has to stay visible.
 */
const WORKSPACE = {
  '/w/guide.md': '# Guide\n\nSee [[absent]].\n',
  '/w/notes.md': '# Notes\n\nSee [[missing]].\n',
  '/w/clean.md': '# Clean\n',
}

/** Boots the product and renders the problems view over it. */
async function problems(): Promise<Awaited<ReturnType<typeof createApplicationContainer>>> {
  const runtime = createInMemoryRuntime({ documents: { ...WORKSPACE }, workspaceRoot: '/w' })
  const container = await createApplicationContainer(runtime)
  await container.resolve(WorkspaceTokens.Facade).boot('/w')
  // The broken-reference finding comes from the link graph, so it has to have
  // looked at the workspace before anything is asked what is wrong with it.
  await indexWorkspaceGraph(container, '/w')
  render(
    <ContainerProvider container={container}>
      <ProblemsView />
    </ContainerProvider>,
  )
  return container
}

describe('showing every problem in the workspace', () => {
  /*
   * The report: the error count in the footer states a number and answers
   * nothing. The question behind it is always *which*.
   */
  it('lists the documents that have problems', async () => {
    await problems()

    await waitFor(() => expect(screen.getByText('guide.md')).toBeInTheDocument())
    expect(screen.getByText('notes.md')).toBeInTheDocument()
  })

  it('leaves out the documents that have none', async () => {
    await problems()

    await waitFor(() => expect(screen.getByText('guide.md')).toBeInTheDocument())
    expect(screen.queryByText('clean.md')).not.toBeInTheDocument()
  })

  it('shows the line each problem sits on, with the text around it', async () => {
    await problems()

    // Enough to judge a finding without opening the document, which is what
    // makes a list of them worth working through.
    await waitFor(() => expect(screen.getAllByText('See [[absent]].').length).toBe(1))
    expect(screen.getAllByText('3').length).toBeGreaterThan(0)
  })

  it('counts how many there are and where', async () => {
    await problems()

    await waitFor(() => expect(screen.getByText(/2 problems in 2 documents/u)).toBeInTheDocument())
  })

  it('breaks the findings down by rule', async () => {
    await problems()

    // One fix to a rule that recurs is worth more than twenty to scattered
    // ones, and the breakdown is what tells them apart.
    await waitFor(() => expect(screen.getByText('unknown-document')).toBeInTheDocument())
  })

  it('opens the document at the problem when one is chosen', async () => {
    const container = await problems()
    const workspace = container.resolve(WorkspaceTokens.Facade)
    await waitFor(() => expect(screen.getByText('guide.md')).toBeInTheDocument())

    await userEvent.click(screen.getAllByText('See [[absent]].')[0]!)

    await waitFor(() => expect(workspace.activeTab()?.path).toBe('/w/guide.md'))
    // On the finding, not at the top of the file: a list that only opens the
    // document has sent you looking for what it already knew.
    const documentId = workspace.activeTab()!.documentId
    expect(workspace.state.buffers[documentId]!.caret).toBeGreaterThan(0)
  })

  it('says so when nothing is wrong', async () => {
    const runtime = createInMemoryRuntime({
      documents: { '/w/clean.md': '# Clean\n' },
      workspaceRoot: '/w',
    })
    const container = await createApplicationContainer(runtime)
    await container.resolve(WorkspaceTokens.Facade).boot('/w')
    render(
      <ContainerProvider container={container}>
        <ProblemsView />
      </ContainerProvider>,
    )

    await waitFor(() => expect(screen.getByText('No problems found.')).toBeInTheDocument())
  })
})
