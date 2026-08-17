import { uid } from '@xmled/common'
import { isLeaf, type PanelLeaf, type PanelNode, type TabState } from '../model'

/**
 * Builds an empty panel.
 *
 * @param id - Identifier of the panel, generated when absent.
 * @returns The empty panel.
 */
export function createPanel(id: string = uid('panel')): PanelLeaf {
  return { kind: 'leaf', id, tabs: [], activeTabId: null }
}

/**
 * Lists every panel of a layout, in display order.
 *
 * @param node - Layout to walk.
 * @returns The panels holding tabs.
 */
export function panelsOf(node: PanelNode): PanelLeaf[] {
  return isLeaf(node) ? [node] : node.children.flatMap(panelsOf)
}

/**
 * Lists every open tab of a layout.
 *
 * @param node - Layout to walk.
 * @returns The tabs, panel by panel.
 */
export function tabsOf(node: PanelNode): TabState[] {
  return panelsOf(node).flatMap((panel) => [...panel.tabs])
}

/**
 * Finds the panel a tab belongs to.
 *
 * @param node - Layout to search.
 * @param tabId - Identifier of the tab.
 * @returns The owning panel, or `null` when the tab is closed.
 */
export function panelOfTab(node: PanelNode, tabId: string): PanelLeaf | null {
  return panelsOf(node).find((panel) => panel.tabs.some((tab) => tab.id === tabId)) ?? null
}

/**
 * Finds a tab by the document it shows.
 *
 * @param node - Layout to search.
 * @param documentId - Identifier of the document.
 * @returns The tab, or `null` when the document is not open.
 */
export function tabOfDocument(node: PanelNode, documentId: string): TabState | null {
  return tabsOf(node).find((tab) => tab.documentId === documentId) ?? null
}

/**
 * Adds a tab to a panel and activates it.
 *
 * @param node - Layout to update.
 * @param panelId - Panel receiving the tab.
 * @param tab - Tab to add.
 * @returns The updated layout.
 */
export function addTab(node: PanelNode, panelId: string, tab: TabState): PanelNode {
  return mapPanels(node, (panel) =>
    panel.id === panelId ? { ...panel, tabs: [...panel.tabs, tab], activeTabId: tab.id } : panel,
  )
}

/**
 * Activates a tab inside its panel.
 *
 * @param node - Layout to update.
 * @param tabId - Tab to activate.
 * @returns The updated layout.
 */
export function activateTab(node: PanelNode, tabId: string): PanelNode {
  return mapPanels(node, (panel) =>
    panel.tabs.some((tab) => tab.id === tabId) ? { ...panel, activeTabId: tabId } : panel,
  )
}

/**
 * Replaces some fields of a tab.
 *
 * @param node - Layout to update.
 * @param tabId - Tab to patch.
 * @param patch - Fields to replace.
 * @returns The updated layout.
 */
export function updateTab(node: PanelNode, tabId: string, patch: Partial<TabState>): PanelNode {
  return mapPanels(node, (panel) => ({
    ...panel,
    tabs: panel.tabs.map((tab) => (tab.id === tabId ? { ...tab, ...patch } : tab)),
  }))
}

/**
 * Closes a tab, dropping the panel when it becomes empty.
 *
 * @param node - Layout to update.
 * @param tabId - Tab to close.
 * @returns The updated layout.
 */
export function closeTab(node: PanelNode, tabId: string): PanelNode {
  const withoutTab = mapPanels(node, (panel) => {
    if (!panel.tabs.some((tab) => tab.id === tabId)) {
      return panel
    }
    const tabs = panel.tabs.filter((tab) => tab.id !== tabId)
    const active =
      panel.activeTabId === tabId ? (tabs[tabs.length - 1]?.id ?? null) : panel.activeTabId
    return { ...panel, tabs, activeTabId: active }
  })
  return prune(withoutTab)
}

/**
 * Moves a tab into another panel, dropping the panel it leaves behind when
 * that panel becomes empty.
 *
 * The tab keeps its identity and its buffer: this is the same tab in a new
 * place, not a second view of the document.
 *
 * @param node - Layout to update.
 * @param tabId - Tab to move.
 * @param panelId - Panel receiving the tab.
 * @returns The updated layout, unchanged when the tab is already there.
 */
export function moveTab(node: PanelNode, tabId: string, panelId: string): PanelNode {
  const source = panelOfTab(node, tabId)
  const moved = source?.tabs.find((tab) => tab.id === tabId)
  if (!source || !moved || source.id === panelId) {
    return node
  }
  const detached = mapPanels(node, (panel) => {
    if (panel.id !== source.id) {
      return panel
    }
    const tabs = panel.tabs.filter((tab) => tab.id !== tabId)
    const active =
      panel.activeTabId === tabId ? (tabs[tabs.length - 1]?.id ?? null) : panel.activeTabId
    return { ...panel, tabs, activeTabId: active }
  })
  // Attach before pruning: an emptied source disappears, the target keeps
  // the tab it has just been given.
  return prune(addTab(detached, panelId, moved))
}

/**
 * Splits a panel in two, giving the new half no tabs.
 *
 * @param node - Layout to update.
 * @param panelId - Panel to split.
 * @param direction - Direction the halves are laid out in.
 * @param newPanelId - Identifier of the created panel.
 * @param position - Side the new half is created on, after the existing one by
 * default. Dropping against the left or top edge of a panel puts the new half
 * before it.
 * @returns The updated layout.
 */
export function splitPanel(
  node: PanelNode,
  panelId: string,
  direction: 'row' | 'column',
  newPanelId: string = uid('panel'),
  position: 'before' | 'after' = 'after',
): PanelNode {
  if (isLeaf(node)) {
    if (node.id !== panelId) {
      return node
    }
    const created = createPanel(newPanelId)
    return {
      kind: 'split',
      id: uid('split'),
      direction,
      children: position === 'before' ? [created, node] : [node, created],
      sizes: [0.5, 0.5],
    }
  }
  return {
    ...node,
    children: node.children.map((child) =>
      splitPanel(child, panelId, direction, newPanelId, position),
    ),
  }
}

/**
 * Replaces the relative sizes of a split.
 *
 * @param node - Layout to update.
 * @param splitId - Split to resize.
 * @param sizes - New relative sizes.
 * @returns The updated layout.
 */
export function resizeSplit(node: PanelNode, splitId: string, sizes: readonly number[]): PanelNode {
  if (isLeaf(node)) {
    return node
  }
  const children = node.children.map((child) => resizeSplit(child, splitId, sizes))
  return node.id === splitId ? { ...node, children, sizes } : { ...node, children }
}

/**
 * Applies a transformation to every panel of a layout.
 *
 * @param node - Layout to walk.
 * @param transform - Transformation applied to each panel.
 * @returns The rebuilt layout.
 */
export function mapPanels(node: PanelNode, transform: (panel: PanelLeaf) => PanelLeaf): PanelNode {
  return isLeaf(node)
    ? transform(node)
    : { ...node, children: node.children.map((child) => mapPanels(child, transform)) }
}

/**
 * Removes empty panels and collapses splits left with a single child.
 *
 * @param node - Layout to simplify.
 * @returns The simplified layout, never empty.
 */
export function prune(node: PanelNode): PanelNode {
  if (isLeaf(node)) {
    return node
  }
  const kept: PanelNode[] = []
  const sizes: number[] = []
  let released = 0
  node.children.map(prune).forEach((child, index) => {
    const size = node.sizes[index] ?? 1 / node.children.length
    if (!isLeaf(child) || child.tabs.length > 0) {
      kept.push(child)
      sizes.push(size)
    } else {
      released += size
    }
  })
  if (kept.length === 0) {
    return createPanel()
  }
  if (kept.length === 1) {
    return kept[0] as PanelNode
  }
  return { ...node, children: kept, sizes: absorb(sizes, released) }
}

/**
 * Gives the space a closed panel gave up to the first pane that remains.
 *
 * Sizes used to be redistributed evenly, so closing one tab snapped every
 * other pane to the same width and threw away whatever the user had dragged
 * them to. Only the leftmost — topmost, in a column — changes now, which is the
 * smallest movement that still uses the space.
 *
 * @param sizes - Sizes of the panes that remain, in order.
 * @param released - Space the removed panes were occupying.
 * @returns The sizes to apply, summing to the same total as before.
 */
function absorb(sizes: readonly number[], released: number): number[] {
  const grown = [...sizes]
  grown[0] = (grown[0] ?? 0) + released
  return grown
}
