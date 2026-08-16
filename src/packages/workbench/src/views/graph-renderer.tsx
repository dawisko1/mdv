import { token } from '@xmled/ioc'
import type { DocumentGraph, GraphLayout } from '@xmled/link-viewer/abstractions'
import type { ComponentType } from 'react'

/**
 * What any graph renderer is given, and what it may ask for back.
 *
 * The seam that keeps a drawing library — d3, cytoscape, a canvas engine —
 * out of the domain and out of this package. A renderer receives a graph and
 * a starting layout and reports intents: open this, resolve that. It never
 * reaches for a facade, which is why an edge can replace it with something
 * built on any library at all without the link viewer noticing (ADR 028).
 */
export interface GraphRendererProps {
  /** Nodes and edges, with broken edges and missing nodes marked. */
  readonly graph: DocumentGraph
  /** Suggested starting positions; a renderer may move them afterwards. */
  readonly layout: GraphLayout
  /** The user wants to see a document that exists. */
  readonly onOpen: (path: string) => void
  /** The user wants the missing document at this path to exist. */
  readonly onResolve: (path: string) => void
  /**
   * What counts as asking to open a document.
   *
   * A single click by default. Some people expect a graph to behave like a
   * file manager, where one click selects and two open — a preference, once
   * there is somewhere to put one.
   */
  readonly openOn?: 'click' | 'double-click'
}

/**
 * Abstraction the workbench publishes for drawing the graph.
 */
export const GraphTokens = {
  /**
   * Component drawing the document graph.
   *
   * Optional: without a binding the workbench draws its own, which is why the
   * product ships with no graph library at all. An edge that wants one binds
   * a renderer here and nothing else changes.
   */
  Renderer: token<ComponentType<GraphRendererProps>>('workbench.graph-renderer'),
} as const
