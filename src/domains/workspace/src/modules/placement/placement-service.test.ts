import { CoreTokens, ServiceContainer, installProviders } from '@xmled/ioc'
import {
  FixedClock,
  MemoryDocumentGateway,
  MemoryFileSystem,
  MemoryPreferencesRepository,
  MemorySessionRepository,
  sampleWorkspace,
} from '@xmled/testing'
import { WorkspaceServiceProvider } from '../../provider'
import { WorkspaceCapabilities, WorkspaceTokens } from '../../tokens'
import { isLeaf } from '../../model'
import { panelsOf, tabsOf } from '@xmled/workspace'
import type { WorkspaceFacade } from '@xmled/workspace'
import type { PlacementCapability } from '@xmled/workspace'

async function bootedWorkspace(): Promise<{
  workspace: WorkspaceFacade
  placement: PlacementCapability
}> {
  const files = new MemoryFileSystem({ ...sampleWorkspace })
  const container = new ServiceContainer()
  container.value(CoreTokens.FileSystem, files)
  container.value(CoreTokens.Clock, new FixedClock())
  container.value(WorkspaceTokens.Documents, new MemoryDocumentGateway(files))
  container.value(WorkspaceTokens.PreferencesRepository, new MemoryPreferencesRepository())
  container.value(WorkspaceTokens.SessionRepository, new MemorySessionRepository())
  await installProviders(container, [new WorkspaceServiceProvider({ workspaceRoot: '/w' })])
  const workspace = container.resolve(WorkspaceTokens.Facade)
  await workspace.boot('/w')
  return { workspace, placement: workspace.capability(WorkspaceCapabilities.Placement) }
}

describe('the placement capability', () => {
  it('opens a document into the panel it was dropped on', async () => {
    const { workspace, placement } = await bootedWorkspace()
    const panelId = workspace.state.activePanelId

    const tab = await placement.open({
      path: '/w/guide.xml',
      placement: { kind: 'panel', panelId },
    })

    expect(tab?.documentId).toBe('guide')
    expect(workspace.state.layout.kind).toBe('leaf')
    expect(tabsOf(workspace.state.layout)).toHaveLength(1)
  })

  it('splits along the edge it was dropped against', async () => {
    const { workspace, placement } = await bootedWorkspace()
    await workspace.openPath('/w/guide.xml')
    const panelId = workspace.state.activePanelId

    await placement.open({
      path: '/w/notes.xml',
      placement: { kind: 'edge', panelId, edge: 'right' },
    })

    const layout = workspace.state.layout
    expect(layout.kind).toBe('split')
    expect(isLeaf(layout) ? [] : layout.direction).toBe('row')
    expect(panelsOf(layout).map((panel) => panel.tabs.map((tab) => tab.documentId))).toEqual([
      ['guide'],
      ['notes'],
    ])
  })

  it('puts the new half before the panel for a left or top edge', async () => {
    const { workspace, placement } = await bootedWorkspace()
    await workspace.openPath('/w/guide.xml')
    const panelId = workspace.state.activePanelId

    await placement.open({
      path: '/w/notes.xml',
      placement: { kind: 'edge', panelId, edge: 'left' },
    })

    expect(
      panelsOf(workspace.state.layout).map((panel) => panel.tabs.map((t) => t.documentId)),
    ).toEqual([['notes'], ['guide']])
  })

  it('splits downwards for a bottom edge', async () => {
    const { workspace, placement } = await bootedWorkspace()
    await workspace.openPath('/w/guide.xml')

    await placement.open({
      path: '/w/notes.xml',
      placement: { kind: 'edge', panelId: workspace.state.activePanelId, edge: 'bottom' },
    })

    const layout = workspace.state.layout
    expect(isLeaf(layout) ? [] : layout.direction).toBe('column')
  })

  it('focuses the panel that received the document', async () => {
    const { workspace, placement } = await bootedWorkspace()
    await workspace.openPath('/w/guide.xml')
    const original = workspace.state.activePanelId

    await placement.open({
      path: '/w/notes.xml',
      placement: { kind: 'edge', panelId: original, edge: 'right' },
    })

    expect(workspace.state.activePanelId).not.toBe(original)
    expect(tabsOf(workspace.state.layout)).toHaveLength(2)
  })

  it('opens the same document a second time by default', async () => {
    const { workspace, placement } = await bootedWorkspace()
    await workspace.openPath('/w/guide.xml')

    await placement.open({
      path: '/w/guide.xml',
      placement: { kind: 'edge', panelId: workspace.state.activePanelId, edge: 'right' },
    })

    const tabs = tabsOf(workspace.state.layout)
    expect(tabs).toHaveLength(2)
    expect(tabs.every((tab) => tab.documentId === 'guide')).toBe(true)
    expect(Object.keys(workspace.state.buffers)).toEqual(['guide'])
  })

  it('focuses the open tab when the caller asks to reuse one', async () => {
    const { workspace, placement } = await bootedWorkspace()
    const first = await workspace.openPath('/w/guide.xml')

    const again = await placement.open({
      path: '/w/guide.xml',
      placement: { kind: 'panel', panelId: workspace.state.activePanelId },
      reuseExisting: true,
    })

    expect(again?.id).toBe(first?.id)
    expect(tabsOf(workspace.state.layout)).toHaveLength(1)
  })

  it('reports nothing for a path that holds no document', async () => {
    const { workspace, placement } = await bootedWorkspace()

    const tab = await placement.open({
      path: '/w/absent.xml',
      placement: { kind: 'panel', panelId: workspace.state.activePanelId },
    })

    expect(tab).toBeNull()
  })

  it('answers where a drop would land', async () => {
    const { workspace, placement } = await bootedWorkspace()
    const panelId = workspace.state.activePanelId
    const bounds = { x: 0, y: 0, width: 400, height: 300 }

    expect(placement.placementAt(panelId, bounds, { x: 200, y: 150 })).toMatchObject({
      kind: 'panel',
    })
    expect(placement.placementAt(panelId, bounds, { x: 3, y: 150 })).toMatchObject({
      edge: 'left',
    })
  })
})
