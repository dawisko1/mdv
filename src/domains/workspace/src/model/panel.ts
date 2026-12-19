/**
 * How a tab renders its document.
 */
export type TabMode = 'editor' | 'split' | 'preview' | 'outline'

/**
 * One tab inside a panel.
 *
 * Usually a document. Sometimes a view of the workspace as a whole — the graph
 * — which is a tab like any other rather than a panel of its own: it can be
 * dragged between panels, put beside a document, or closed, and it gets all of
 * that from already being a tab (ADR 030).
 */
export interface TabState {
  /** Identifier unique across the workspace. */
  readonly id: string
  /** Document shown by the tab, empty for a view. */
  readonly documentId: string
  /** Absolute path of the document, empty for a view. */
  readonly path: string
  /** Title shown on the tab. */
  readonly title: string
  /** Rendering mode of the tab. */
  readonly mode: TabMode
  /**
   * View this tab shows instead of a document.
   *
   * Absent for the ordinary case. The workspace does not know what any given
   * view *is* — the workbench decides what `graph` draws — which is what lets
   * a host add one without this domain changing.
   */
  readonly view?: string
}

/**
 * Tests whether a tab shows a view rather than a document.
 *
 * @param tab - Tab to test.
 * @returns True when the tab has no document behind it.
 */
export function isViewTab(tab: TabState): boolean {
  return tab.view !== undefined
}

/**
 * Panel holding a stack of tabs.
 */
export interface PanelLeaf {
  readonly kind: 'leaf'
  /** Identifier unique across the layout. */
  readonly id: string
  /** Tabs of the panel, in display order. */
  readonly tabs: readonly TabState[]
  /** Tab currently shown, `null` when the panel is empty. */
  readonly activeTabId: string | null
}

/**
 * Panel split into several children.
 */
export interface PanelSplit {
  readonly kind: 'split'
  /** Identifier unique across the layout. */
  readonly id: string
  /** Direction children are laid out in. */
  readonly direction: 'row' | 'column'
  /** Children, in display order. */
  readonly children: readonly PanelNode[]
  /** Relative size of each child, summing to one. */
  readonly sizes: readonly number[]
}

/**
 * Any node of the panel layout.
 */
export type PanelNode = PanelLeaf | PanelSplit

/**
 * Narrows a layout node to a leaf.
 *
 * @param node - Node to test.
 * @returns True when the node holds tabs.
 */
export function isLeaf(node: PanelNode): node is PanelLeaf {
  return node.kind === 'leaf'
}
