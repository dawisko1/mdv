import { waitFor } from '@testing-library/dom'
import { CoreTokens, ServiceContainer, installProviders } from '@mdv/ioc'
import {
  FixedClock,
  MemoryFileSystem,
  MemoryPreferencesRepository,
  MemorySessionRepository,
  MemoryDocumentGateway,
  sampleWorkspace,
} from '@mdv/testing'
import { WorkspaceServiceProvider } from '../provider'
import { WorkspaceTokens } from '../tokens'
import { panelsOf, tabsOf } from '@mdv/workspace'
import type { WorkspaceFacade } from '@mdv/workspace'

interface Harness {
  readonly facade: WorkspaceFacade
  readonly sessions: MemorySessionRepository
  readonly gateway: MemoryDocumentGateway
}

async function harness(
  session: MemorySessionRepository = new MemorySessionRepository(),
): Promise<Harness> {
  const files = new MemoryFileSystem({ ...sampleWorkspace })
  const gateway = new MemoryDocumentGateway(files)
  const container = new ServiceContainer()
  container.value(CoreTokens.FileSystem, files)
  container.value(CoreTokens.Clock, new FixedClock())
  container.value(WorkspaceTokens.Documents, gateway)
  container.value(WorkspaceTokens.PreferencesRepository, new MemoryPreferencesRepository())
  container.value(WorkspaceTokens.SessionRepository, session)
  await installProviders(container, [new WorkspaceServiceProvider({ workspaceRoot: '/w' })])
  const facade = container.resolve(WorkspaceTokens.Facade)
  await facade.boot('/w')
  return { facade, sessions: session, gateway }
}

describe('WorkspaceFacade', () => {
  it('loads preferences and the file tree on boot', async () => {
    const { facade } = await harness()

    expect(facade.state.ready).toBe(true)
    expect(facade.state.files.map((file) => file.name)).toEqual([
      'chapters',
      'guide.md',
      'notes.md',
    ])
  })

  it('opens a document into the active panel', async () => {
    const { facade } = await harness()

    const tab = await facade.openPath('/w/guide.md')

    expect(tab?.documentId).toBe('guide')
    expect(tabsOf(facade.state.layout)).toHaveLength(1)
    expect(facade.state.buffers.guide?.content).toContain('# Getting started')
  })

  it('focuses the existing tab instead of opening twice', async () => {
    const { facade } = await harness()
    const first = await facade.openPath('/w/guide.md')
    const second = await facade.openPath('/w/guide.md')

    expect(second?.id).toBe(first?.id)
    expect(tabsOf(facade.state.layout)).toHaveLength(1)
  })

  it('opens a second document side by side after a split', async () => {
    const { facade } = await harness()
    await facade.openPath('/w/guide.md')
    const created = facade.splitPanel('row')
    await facade.openPath('/w/notes.md', created)

    expect(facade.state.layout.kind).toBe('split')
    expect(panelsOf(facade.state.layout).map((panel) => panel.tabs.length)).toEqual([1, 1])
  })

  it('tracks unsaved edits and clears them on save', async () => {
    const { facade, gateway } = await harness()
    await facade.openPath('/w/guide.md')

    facade.edit('guide', '<guide id="guide">edited</guide>')
    expect(facade.state.buffers.guide?.content).not.toBe(facade.state.buffers.guide?.savedContent)

    await facade.save('guide')
    expect(gateway.saved).toEqual(['/w/guide.md'])
    expect(facade.state.buffers.guide?.content).toBe(facade.state.buffers.guide?.savedContent)
  })

  it('forgets the buffer of a closed document', async () => {
    const { facade } = await harness()
    const tab = await facade.openPath('/w/guide.md')

    facade.closeTab(tab?.id ?? '')

    expect(facade.state.buffers.guide).toBeUndefined()
    expect(tabsOf(facade.state.layout)).toEqual([])
  })

  it('records the folder it booted on, so the next launch can reopen it', async () => {
    const { sessions } = await harness()

    // Debounced like every other session save; nothing has to be opened first.
    await waitFor(() => expect(sessions.stored?.root).toBe('/w'))
  })

  it('persists the return point on shutdown', async () => {
    const { facade, sessions } = await harness()
    await facade.openPath('/w/guide.md')
    facade.setCaret('guide', 12)

    await facade.shutdown()

    expect(sessions.stored?.root).toBe('/w')
    expect(sessions.stored?.carets.guide).toBe(12)
    expect(
      tabsOf(sessions.stored?.layout ?? { kind: 'leaf', id: 'x', tabs: [], activeTabId: null }),
    ).toHaveLength(1)
  })

  it('reopens the previous tabs and carets on the next run', async () => {
    const first = await harness()
    await first.facade.openPath('/w/guide.md')
    await first.facade.openPath('/w/notes.md')
    first.facade.setCaret('guide', 7)
    await first.facade.shutdown()

    const second = await harness(first.sessions)

    expect(tabsOf(second.facade.state.layout).map((tab) => tab.documentId)).toEqual([
      'guide',
      'notes',
    ])
    expect(second.facade.state.buffers.guide?.caret).toBe(7)
  })

  it('brings a view tab back without asking storage for a document', async () => {
    const first = await harness()
    await first.facade.openPath('/w/guide.md')
    first.facade.openView('graph', 'Graph')
    await first.facade.shutdown()

    const second = await harness(first.sessions)

    // A view has no document behind it. Restoring one used to hand its empty
    // path to storage, which resolved to the workspace root — a directory that
    // exists, and then fails on read with EISDIR.
    const restored = tabsOf(second.facade.state.layout)
    expect(restored.map((tab) => tab.view ?? tab.documentId)).toEqual(['guide', 'graph'])
  })

  it('keeps a view tab even when every document is gone', async () => {
    const first = await harness()
    first.facade.openView('graph', 'Graph')
    await first.facade.shutdown()

    const second = await harness(first.sessions)

    expect(tabsOf(second.facade.state.layout).map((tab) => tab.view)).toEqual(['graph'])
  })

  it('drops tabs whose file disappeared between runs', async () => {
    const first = await harness()
    await first.facade.openPath('/w/guide.md')
    await first.facade.shutdown()
    const stored = first.sessions.stored
    first.sessions.stored = stored
      ? { ...stored, layout: renameTabPaths(stored.layout, '/w/gone.md') }
      : null

    const second = await harness(first.sessions)

    expect(tabsOf(second.facade.state.layout)).toEqual([])
  })

  it('runs a registered command through the palette', async () => {
    const { facade } = await harness()
    let ran = false
    facade.registerCommands([
      { id: 'test.run', title: 'Run the test', category: 'Test', run: () => void (ran = true) },
    ])

    expect(facade.searchCommands('run test').map((command) => command.id)).toContain('test.run')
    await facade.runCommand('test.run')
    expect(ran).toBe(true)
  })

  it('stores preference changes', async () => {
    const { facade } = await harness()

    await facade.updatePreferences({ theme: 'dark', fontSize: 18 })

    expect(facade.state.preferences).toMatchObject({ theme: 'dark', fontSize: 18 })
  })
})

/** Rewrites every tab of a layout to point at another path. */
function renameTabPaths<T extends { kind: string }>(layout: T, path: string): T {
  const node = layout as unknown as {
    kind: string
    tabs?: { path: string }[]
    children?: unknown[]
  }
  if (node.kind === 'leaf') {
    return { ...node, tabs: (node.tabs ?? []).map((tab) => ({ ...tab, path })) } as unknown as T
  }
  return {
    ...node,
    children: (node.children ?? []).map((child) => renameTabPaths(child as T, path)),
  } as unknown as T
}
