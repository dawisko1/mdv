import { defaultPreferences } from '@xmled/workspace'
import { initialWorkspaceState } from '@xmled/workspace'
import { WorkspaceStore } from '@xmled/workspace'

function storeWithListener(): { store: WorkspaceStore; changes: () => number } {
  const store = new WorkspaceStore(initialWorkspaceState('/w', defaultPreferences))
  let count = 0
  store.changes.subscribe(() => {
    count += 1
  })
  return { store, changes: () => count }
}

describe('WorkspaceStore', () => {
  it('publishes a change when the state really changes', () => {
    const { store, changes } = storeWithListener()

    store.setPaletteOpen(true)

    expect(changes()).toBe(1)
    expect(store.snapshot.paletteOpen).toBe(true)
  })

  it('stays silent when a write changes nothing', () => {
    const { store, changes } = storeWithListener()

    store.setActivePanel(store.snapshot.activePanelId)
    store.setPaletteOpen(false)
    store.setReady(false)

    expect(changes()).toBe(0)
  })

  it('keeps the same state object for a redundant write', () => {
    const { store } = storeWithListener()
    const before = store.snapshot

    store.setActivePanel(before.activePanelId)

    expect(store.snapshot).toBe(before)
  })

  it('ignores a buffer patch that proposes the current values', () => {
    const { store, changes } = storeWithListener()
    store.setBuffer('guide', { content: '<a />', savedContent: '<a />', caret: 4 })

    store.patchBuffer('guide', { caret: 4 })
    store.patchBuffer('guide', { content: '<a />' })

    expect(changes()).toBe(1)
  })

  it('applies a buffer patch that changes a value', () => {
    const { store, changes } = storeWithListener()
    store.setBuffer('guide', { content: '<a />', savedContent: '<a />', caret: 0 })

    store.patchBuffer('guide', { caret: 7 })

    expect(changes()).toBe(2)
    expect(store.snapshot.buffers.guide?.caret).toBe(7)
  })

  it('ignores a patch for a document that is not open', () => {
    const { store, changes } = storeWithListener()

    store.patchBuffer('unknown', { caret: 3 })

    expect(changes()).toBe(0)
  })
})
