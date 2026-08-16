/**
 * Side of a panel a document can be dropped against.
 */
export type PanelEdge = 'left' | 'right' | 'top' | 'bottom'

/**
 * Rectangle of a panel, in whatever coordinate space the caller uses.
 *
 * Plain numbers on purpose: the domain decides where a document lands, and it
 * must be able to do so without a DOM.
 */
export interface Bounds {
  /** Left coordinate. */
  readonly x: number
  /** Top coordinate. */
  readonly y: number
  /** Width of the panel. */
  readonly width: number
  /** Height of the panel. */
  readonly height: number
}

/**
 * A point in the same space as {@link Bounds}.
 */
export interface Point {
  /** Horizontal coordinate. */
  readonly x: number
  /** Vertical coordinate. */
  readonly y: number
}

/**
 * Where a document should be opened.
 *
 * This is the vocabulary the workspace publishes: a placement says *where*,
 * never *how the user expressed it*. Drag and drop is one way to produce one;
 * a command, a keyboard shortcut or a test is another.
 */
export type Placement =
  | {
      /** Open in the panel itself. */
      readonly kind: 'panel'
      /** Panel receiving the document. */
      readonly panelId: string
    }
  | {
      /** Split the panel and open in the new half. */
      readonly kind: 'edge'
      /** Panel being split. */
      readonly panelId: string
      /** Side the new half is created on. */
      readonly edge: PanelEdge
    }

/**
 * A request to open a document somewhere.
 */
export interface OpenIntent {
  /** Absolute path of the document. */
  readonly path: string
  /** Where it should land. */
  readonly placement: Placement
  /**
   * True to focus an already open tab instead of opening another one.
   * Placement-driven opens default to `false`, so a document can be shown in
   * several panels at once.
   */
  readonly reuseExisting?: boolean
}

/**
 * A request to move an open tab somewhere else.
 *
 * Distinct from {@link OpenIntent} because the answer to "the document is
 * already open" differs: opening may show it twice, moving never does.
 */
export interface MoveIntent {
  /** Tab being moved. */
  readonly tabId: string
  /** Where it should land. */
  readonly placement: Placement
}

/**
 * Distance from a panel edge, in pixels, within which a drop splits the panel
 * rather than opening inside it.
 *
 * The value users actually get comes from their preferences; this is the
 * number a fresh installation starts with.
 */
export const DEFAULT_EDGE_THRESHOLD = 20

/**
 * Maps an edge onto the split it produces.
 *
 * @param edge - Side the document was dropped against.
 * @returns The direction of the split and which half is the new one.
 */
export function splitForEdge(edge: PanelEdge): {
  readonly direction: 'row' | 'column'
  readonly position: 'before' | 'after'
} {
  switch (edge) {
    case 'left':
      return { direction: 'row', position: 'before' }
    case 'right':
      return { direction: 'row', position: 'after' }
    case 'top':
      return { direction: 'column', position: 'before' }
    default:
      return { direction: 'column', position: 'after' }
  }
}
