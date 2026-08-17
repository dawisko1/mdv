import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CoreTokens, ServiceContainer, installProviders } from '@xmled/ioc'
import { EditorServiceProvider, EditorTokens } from '@xmled/editor'
import { LinkViewerServiceProvider, LinkTokens } from '@xmled/link-viewer'
import { EventServiceProvider } from '@xmled/events'
import { NotificationServiceProvider } from '@xmled/notifications'
import { TaskServiceProvider } from '@xmled/tasks'
import { ThemeServiceProvider } from '@xmled/theme'
import { ObservabilityServiceProvider } from '@xmled/observability'
import { StorageServiceProvider, StorageTokens } from '@xmled/storage'
import { MemoryStorageDriver } from '@xmled/storage-drivers'
import { WorkspaceServiceProvider, WorkspaceTokens } from '@xmled/workspace'
import {
  FixedClock,
  MemoryFileSystem,
  MemoryPreferencesRepository,
  MemorySessionRepository,
  MemoryDocumentGateway,
  sampleWorkspace,
} from '@xmled/testing'
import { ContainerProvider } from '@xmled/workbench'
import { Workbench } from './workbench'

async function bootedContainer(
  sessions = new MemorySessionRepository(),
): Promise<{ container: ServiceContainer; sessions: MemorySessionRepository }> {
  const files = new MemoryFileSystem({ ...sampleWorkspace })
  const container = new ServiceContainer()
  container.value(CoreTokens.FileSystem, files)
  container.value(CoreTokens.Clock, new FixedClock())
  container.value(WorkspaceTokens.Documents, new MemoryDocumentGateway(files))
  container.value(WorkspaceTokens.PreferencesRepository, new MemoryPreferencesRepository())
  container.value(WorkspaceTokens.SessionRepository, sessions)
  container.value(StorageTokens.Driver, new MemoryStorageDriver({ ...sampleWorkspace }))
  await installProviders(container, [
    new ObservabilityServiceProvider({ severity: 'error', scope: 'test' }),
    new EventServiceProvider(),
    new ThemeServiceProvider(),
    new NotificationServiceProvider(),
    new TaskServiceProvider(),
    new StorageServiceProvider(),
    new EditorServiceProvider({ workspaceRoot: '/w' }),
    new LinkViewerServiceProvider(),
    new WorkspaceServiceProvider({ workspaceRoot: '/w' }),
  ])
  await container.resolve(LinkTokens.Facade).indexWorkspace('/w')
  await container.resolve(WorkspaceTokens.Facade).boot('/w')
  return { container, sessions }
}

async function renderWorkbench(
  sessions?: MemorySessionRepository,
): Promise<{ container: ServiceContainer; sessions: MemorySessionRepository }> {
  const booted = await bootedContainer(sessions)
  render(
    <ContainerProvider container={booted.container}>
      <Workbench />
    </ContainerProvider>,
  )
  return booted
}

describe('Workbench', () => {
  it('lists the workspace files', async () => {
    await renderWorkbench()

    expect(await screen.findByText('guide.xml')).toBeInTheDocument()
    expect(screen.getByText('notes.xml')).toBeInTheDocument()
  })

  it('opens a document in a tab and mounts the editor', async () => {
    await renderWorkbench()

    await userEvent.click(await screen.findByText('guide.xml'))

    expect(await screen.findByRole('tab')).toHaveTextContent('guide')
    expect(await screen.findByTestId('editor-guide')).toBeInTheDocument()
    expect(screen.getByTestId('editor-guide').textContent).toContain('Getting started')
  })

  it('switches a tab to the document tree and back', async () => {
    await renderWorkbench()
    await userEvent.click(await screen.findByText('guide.xml'))

    await userEvent.click(await screen.findByLabelText('Show document tree'))

    const outline = await screen.findByRole('tree', { name: /Outline of guide/ })
    expect(
      within(outline)
        .getAllByRole('treeitem')
        .map((row) => row.textContent),
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining('guide'),
        expect.stringContaining('section'),
        expect.stringContaining('title'),
      ]),
    )

    await userEvent.click(screen.getByLabelText('Show editor'))
    expect(await screen.findByTestId('editor-guide')).toBeInTheDocument()
  })

  it('opens the command palette with its shortcut and runs a command', async () => {
    const { container } = await renderWorkbench()
    await userEvent.click(await screen.findByText('guide.xml'))

    await userEvent.keyboard('{Control>}p{/Control}')

    const palette = await screen.findByRole('dialog', { name: 'Command palette' })
    await userEvent.type(within(palette).getByLabelText('Command'), 'split panel right')
    await userEvent.click(within(palette).getByText('Split panel right'))

    await waitFor(() =>
      expect(container.resolve(WorkspaceTokens.Facade).state.layout.kind).toBe('split'),
    )
  })

  it('shows two panels side by side after a split', async () => {
    await renderWorkbench()
    await userEvent.click(await screen.findByText('guide.xml'))

    await userEvent.click(await screen.findByLabelText('Split right'))
    await userEvent.click(screen.getByText('notes.xml'))

    await waitFor(() => expect(screen.getAllByRole('tablist')).toHaveLength(2))
    expect(screen.getAllByRole('tab').map((tab) => tab.textContent)).toEqual(
      expect.arrayContaining([expect.stringContaining('guide'), expect.stringContaining('notes')]),
    )
  })

  it('reports diagnostics of the open document in the status bar', async () => {
    await renderWorkbench()
    await userEvent.click(await screen.findByText('prose.xml'))

    const status = await screen.findByRole('status')
    await waitFor(() => expect(status).toHaveTextContent(/language hints/))
    expect(status).toHaveTextContent('0 errors')
  })

  it('reopens the tabs of the previous session', async () => {
    const first = await renderWorkbench()
    await userEvent.click(await screen.findByText('guide.xml'))
    await first.container.resolve(WorkspaceTokens.Facade).shutdown()
    screen.getByRole('tab')
    document.body.innerHTML = ''

    await renderWorkbench(first.sessions)

    expect(await screen.findByRole('tab')).toHaveTextContent('guide')
  })

  it('drives a full session without a React warning', async () => {
    const complaints: unknown[] = []
    const original = console.error
    console.error = (...args: unknown[]) => complaints.push(args[0])

    try {
      await renderWorkbench()
      await userEvent.click(await screen.findByText('guide.xml'))
      await userEvent.click(await screen.findByLabelText('Split right'))
      await userEvent.click(screen.getByText('notes.xml'))
      await userEvent.click(screen.getAllByRole('tab')[0] as HTMLElement)
    } finally {
      console.error = original
    }

    expect(complaints).toEqual([])
  })

  it('resolves the same facade for every view', async () => {
    const { container } = await renderWorkbench()

    expect(container.resolve(EditorTokens.Facade)).toBe(container.resolve(EditorTokens.Facade))
  })
})
