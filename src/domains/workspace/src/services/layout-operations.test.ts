import {
  addTab,
  closeTab,
  createPanel,
  moveTab,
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

  it('moves a tab into another panel', () => {
    const split = splitPanel(createPanel('p1'), 'p1', 'row', 'p2')
    const layout = addTab(addTab(split, 'p1', tab('a')), 'p1', tab('b'))

    const moved = moveTab(layout, 'b', 'p2')

    expect(panelsOf(moved).map((panel) => panel.tabs.map((item) => item.id))).toEqual([
      ['a'],
      ['b'],
    ])
  })

  it('activates the tab in the panel that receives it', () => {
    const split = splitPanel(createPanel('p1'), 'p1', 'row', 'p2')
    const layout = addTab(addTab(split, 'p1', tab('a')), 'p1', tab('b'))

    const moved = moveTab(layout, 'b', 'p2')

    expect(panelsOf(moved)[1]).toMatchObject({ activeTabId: 'b' })
  })

  it('activates what remains in the panel the tab left', () => {
    const split = splitPanel(createPanel('p1'), 'p1', 'row', 'p2')
    const layout = addTab(addTab(addTab(split, 'p1', tab('a')), 'p1', tab('b')), 'p2', tab('c'))

    const moved = moveTab(layout, 'b', 'p2')

    expect(panelsOf(moved)[0]).toMatchObject({ activeTabId: 'a' })
  })

  it('drops the panel a tab leaves empty', () => {
    const split = splitPanel(createPanel('p1'), 'p1', 'row', 'p2')
    const layout = addTab(addTab(split, 'p1', tab('a')), 'p2', tab('b'))

    const moved = moveTab(layout, 'a', 'p2')

    expect(panelsOf(moved)).toHaveLength(1)
    expect(tabsOf(moved).map((item) => item.id)).toEqual(['b', 'a'])
  })

  it('keeps the layout as it was when the tab is already in the panel', () => {
    const layout = addTab(createPanel('p1'), 'p1', tab('a'))

    expect(moveTab(layout, 'a', 'p1')).toBe(layout)
  })

  it('keeps the layout as it was when the tab is unknown', () => {
    const layout = addTab(createPanel('p1'), 'p1', tab('a'))

    expect(moveTab(layout, 'gone', 'p1')).toBe(layout)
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
