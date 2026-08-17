import {
  addTab,
  closeTab,
  createPanel,
  moveTab,
  panelsOf,
  prune,
  resizeSplit,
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

describe('what closing a panel does to the ones that remain', () => {
  /** Sizes of a split node, or an empty list for a leaf. */
  function sizesOf(node: PanelNode): readonly number[] {
    return node.kind === 'split' ? node.sizes : []
  }

  /**
   * `a | (b | c)`, with the outer split dragged well away from centre.
   *
   * Nesting is what exposed the defect: closing `c` empties the inner split
   * and leaves the outer one untouched, so the outer sizes are the ones that
   * should survive.
   */
  function nested(): PanelNode {
    const one = addTab(createPanel('p1'), 'p1', tab('a'))
    const two = addTab(splitPanel(one, 'p1', 'row', 'p2'), 'p2', tab('b'))
    const three = addTab(splitPanel(two, 'p2', 'row', 'p3'), 'p3', tab('c'))
    return resizeSplit(three, three.kind === 'split' ? three.id : '', [0.25, 0.75])
  }

  it('leaves an untouched split at the size the user dragged it to', () => {
    const before = nested()

    const after = closeTab(before, 'c')

    // Sizes were rebuilt evenly at every level on every prune, so closing any
    // tab anywhere snapped every split back to 50/50 — the jarring shift.
    expect(sizesOf(before)).toEqual([0.25, 0.75])
    expect(sizesOf(after)).toEqual([0.25, 0.75])
  })

  it('gives the space a closed pane held to the leftmost one', () => {
    // Built by hand: `splitPanel` only ever makes a pair, so a split wide
    // enough to lose one child and still have two is not reachable through the
    // ordinary operations — but `prune` accepts one, and a layout restored from
    // an older session may be one.
    const three: PanelNode = {
      kind: 'split',
      id: 's1',
      direction: 'row',
      children: [
        addTab(createPanel('p1'), 'p1', tab('a')),
        createPanel('p2'),
        addTab(createPanel('p3'), 'p3', tab('c')),
      ],
      sizes: [0.1, 0.2, 0.7],
    }

    const after = prune(three)

    // The middle pane was empty; its 0.2 goes to the first survivor and the
    // last one does not move at all.
    expect(sizesOf(after)[0]).toBeCloseTo(0.3)
    expect(sizesOf(after)[1]).toBe(0.7)
  })

  it('keeps the sizes summing to one', () => {
    expect(sizesOf(closeTab(nested(), 'c')).reduce((sum, size) => sum + size, 0)).toBeCloseTo(1)
  })

  it('still collapses a split left with a single pane', () => {
    const two = addTab(
      splitPanel(addTab(createPanel('p1'), 'p1', tab('a')), 'p1', 'row', 'p2'),
      'p2',
      tab('b'),
    )

    expect(closeTab(two, 'b').kind).toBe('leaf')
  })
})
