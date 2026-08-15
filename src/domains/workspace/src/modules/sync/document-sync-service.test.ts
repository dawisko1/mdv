import { CoreTokens, ServiceContainer, installProviders, token } from '@xmled/ioc'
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
import { tabsOf } from '@xmled/workspace'
import { CapabilityNotMountedError } from '@xmled/workspace'
import type { WorkspaceFacade } from '@xmled/workspace'
import type { DocumentSyncCapability, DocumentSynced } from '@xmled/workspace'

interface Harness {
  readonly workspace: WorkspaceFacade
  readonly sync: DocumentSyncCapability
  readonly files: MemoryFileSystem
}

async function bootedWorkspace(): Promise<Harness> {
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
  return { workspace, sync: workspace.capability(WorkspaceCapabilities.Sync), files }
}

/** Opens the same document twice, side by side. */
async function twoTabsOnGuide(harness: Harness): Promise<void> {
  const placement = harness.workspace.capability(WorkspaceCapabilities.Placement)
  await harness.workspace.openPath('/w/guide.xml')
  await placement.open({
    path: '/w/guide.xml',
    placement: { kind: 'edge', panelId: harness.workspace.state.activePanelId, edge: 'right' },
  })
}

describe('the sync capability', () => {
  it('lists every tab showing a document', async () => {
    const harness = await bootedWorkspace()
    await twoTabsOnGuide(harness)

    expect(harness.sync.tabsShowing('guide')).toHaveLength(2)
    expect(harness.sync.tabsShowing('notes')).toEqual([])
  })

  it('counts a revision per save', async () => {
    const harness = await bootedWorkspace()
    await twoTabsOnGuide(harness)

    expect(harness.sync.revisionOf('guide')).toBe(0)
    await harness.workspace.save('guide')
    await harness.workspace.save('guide')

    expect(harness.sync.revisionOf('guide')).toBe(2)
  })

  it('announces the save to every tab holding the document', async () => {
    const harness = await bootedWorkspace()
    await twoTabsOnGuide(harness)
    const seen: DocumentSynced[] = []
    harness.sync.changes.subscribe((event) => seen.push(event))

    await harness.workspace.save('guide')

    expect(seen).toHaveLength(1)
    expect(seen[0]?.documentId).toBe('guide')
    expect(seen[0]?.tabs).toHaveLength(2)
  })

  it('brings every tab to what was actually written', async () => {
    const harness = await bootedWorkspace()
    await twoTabsOnGuide(harness)
    await harness.workspace.updatePreferences({ formatOnSave: true })

    harness.workspace.edit('guide', '   <guide id="guide">edited</guide>   ')
    await harness.workspace.save('guide')

    // The gateway normalises on save; both tabs read the one buffer, so both
    // show the stored text rather than what was submitted.
    const stored = await harness.files.read('/w/guide.xml')
    expect(stored).toBe('<guide id="guide">edited</guide>')
    expect(harness.workspace.state.buffers.guide?.content).toBe(stored)
    expect(harness.workspace.state.buffers.guide?.savedContent).toBe(stored)
    expect(tabsOf(harness.workspace.state.layout)).toHaveLength(2)
  })

  it('leaves the document clean after a save', async () => {
    const harness = await bootedWorkspace()
    await twoTabsOnGuide(harness)

    harness.workspace.edit('guide', '<guide>changed</guide>')
    await harness.workspace.save('guide')

    const buffer = harness.workspace.state.buffers.guide
    expect(buffer?.content).toBe(buffer?.savedContent)
  })
})

describe('mounting', () => {
  it('refuses a capability no module provides', async () => {
    const harness = await bootedWorkspace()

    expect(() => harness.workspace.capability(token<string>('absent'))).toThrow(
      CapabilityNotMountedError,
    )
    expect(harness.workspace.hasCapability(WorkspaceCapabilities.Placement)).toBe(true)
  })
})
