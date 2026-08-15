import {
  addTab,
  closeTab,
  createPanel,
  panelsOf,
  splitPanel,
  tabsOf,
  updateTab,
} from '@xmled/workspace'
import type { PanelNode, TabState } from '../model/panel'

const tab = (id: string): TabState => ({
  id,
  documentId: id,
  path: `/w/${id}.xml`,
  title: id,
  mode: 'editor',
})

describe('layout operations', () => {
  it('adds a tab and activates it', () => {
    const layout = addTab(createPanel('p1'), 'p1', tab('a'))

    expect(panelsOf(layout)[0]).toMatchObject({ activeTabId: 'a' })
    expect(tabsOf(layout)).toHaveLength(1)
  })

  it('splits a panel into two halves', () => {
    const layout = splitPanel(addTab(createPanel('p1'), 'p1', tab('a')), 'p1', 'row', 'p2')

    expect(layout.kind).toBe('split')
    expect(panelsOf(layout).map((panel) => panel.id)).toEqual(['p1', 'p2'])
  })

  it('opens a document in the second panel without touching the first', () => {
    const split = splitPanel(addTab(createPanel('p1'), 'p1', tab('a')), 'p1', 'row', 'p2')
    const layout = addTab(split, 'p2', tab('b'))

    expect(panelsOf(layout).map((panel) => panel.tabs.map((item) => item.id))).toEqual([
      ['a'],
      ['b'],
    ])
  })

  it('activates the previous tab when the active one closes', () => {
    const layout = addTab(addTab(createPanel('p1'), 'p1', tab('a')), 'p1', tab('b'))

    expect(panelsOf(closeTab(layout, 'b'))[0]?.activeTabId).toBe('a')
  })

  it('collapses a split once one half is emptied', () => {
    const split: PanelNode = addTab(
      splitPanel(addTab(createPanel('p1'), 'p1', tab('a')), 'p1', 'row', 'p2'),
      'p2',
      tab('b'),
    )

    const collapsed = closeTab(split, 'b')

    expect(collapsed.kind).toBe('leaf')
    expect(tabsOf(collapsed).map((item) => item.id)).toEqual(['a'])
  })

  it('keeps an empty panel when the last tab closes', () => {
    const layout = closeTab(addTab(createPanel('p1'), 'p1', tab('a')), 'a')

    expect(layout.kind).toBe('leaf')
    expect(tabsOf(layout)).toEqual([])
  })

  it('patches a tab in place', () => {
    const layout = updateTab(addTab(createPanel('p1'), 'p1', tab('a')), 'a', { mode: 'outline' })

    expect(tabsOf(layout)[0]?.mode).toBe('outline')
  })
})
