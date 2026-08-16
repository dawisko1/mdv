import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement } from 'react'
import { LinkTokens } from '@xmled/link-viewer/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { EmptyState, Surface } from '@xmled/ui'
import { useOptionalService, useService } from '../container/container-context'
import { useCreateMissingDocument } from '../hooks/use-missing-document'
import { ForceGraph } from './force-graph'
import { GraphTokens } from './graph-renderer'
import styles from './graph-view.module.css'

/** Size used before the panel has been measured. */
const INITIAL = { width: 640, height: 480 }

/**
 * Document graph: one node per document, one edge per reference.
 *
 * The panel owns the questions — what is in the graph, what a click means —
 * and delegates the drawing. A renderer bound in the container replaces the
 * built-in one, so an edge can use a graph library without this file or the
 * link viewer domain changing (ADR 028).
 *
 * @returns The rendered graph panel.
 */
export function GraphView(): ReactElement {
  const links = useOptionalService(LinkTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const Renderer = useOptionalService(GraphTokens.Renderer) ?? ForceGraph
  const createMissing = useCreateMissingDocument()
  const [revision, setRevision] = useState(0)
  const [size, setSize] = useState(INITIAL)
  const host = useRef<HTMLDivElement>(null)

  // The graph is laid out at the size it is actually drawn at. Laying it out
  // at a fixed square and scaling to fit is what made it a rectangle floating
  // in the middle of its own tab.
  useEffect(() => {
    const element = host.current
    if (!element || typeof ResizeObserver === 'undefined') {
      return undefined
    }
    const observer = new ResizeObserver(([entry]) => {
      const box = entry?.contentRect
      if (box && box.width > 0 && box.height > 0) {
        setSize({ width: Math.round(box.width), height: Math.round(box.height) })
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // The index announces itself whenever it changes, and it now changes
  // whenever the workspace does (ADR 027), so the picture stays current.
  useEffect(() => links?.changes.subscribe(() => setRevision((value) => value + 1)), [links])

  const model = useMemo(
    () => (links ? { graph: links.graph(), layout: links.layout(size.width, size.height) } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [links, revision, size.width, size.height],
  )

  const open = useCallback(
    (path: string) => {
      void workspace.openPath(path)
    },
    [workspace],
  )

  const resolve = useCallback(
    (path: string) => {
      void createMissing(path)
    },
    [createMissing],
  )

  return (
    <Surface sunken className={styles.graph}>
      <div ref={host} className={styles.canvas}>
        {!model || model.graph.nodes.length === 0 ? (
          <EmptyState
            title="No links yet"
            hint="Add a reference element to connect two documents."
          />
        ) : (
          <Renderer graph={model.graph} layout={model.layout} onOpen={open} onResolve={resolve} />
        )}
      </div>
    </Surface>
  )
}
