import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react'
import { LinkTokens } from '@xmled/link-viewer/abstractions'
import { WorkspaceTokens } from '@xmled/workspace/abstractions'
import { EmptyState, Surface, Toolbar } from '@xmled/ui'
import { useOptionalService, useService } from '../container/container-context'
import styles from './graph-view.module.css'

const WIDTH = 320
const HEIGHT = 320
const RADIUS = 6

/**
 * Document graph: one node per document, one edge per reference.
 *
 * @returns The rendered graph panel.
 */
export function GraphView(): ReactElement {
  const links = useOptionalService(LinkTokens.Facade)
  const workspace = useService(WorkspaceTokens.Facade)
  const [revision, setRevision] = useState(0)

  useEffect(() => links?.changes.subscribe(() => setRevision((value) => value + 1)), [links])

  const layout = useMemo(
    () => (links ? { graph: links.graph(), placement: links.layout(WIDTH, HEIGHT) } : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [links, revision],
  )

  const open = useCallback(
    (path: string) => {
      void workspace.openPath(path)
    },
    [workspace],
  )

  if (!layout || layout.graph.nodes.length === 0) {
    return (
      <Surface sunken className={styles.graph}>
        <Toolbar title="Graph" />
        <EmptyState title="No links yet" hint="Add a reference element to connect two documents." />
      </Surface>
    )
  }

  const { graph, placement } = layout

  return (
    <Surface sunken className={styles.graph}>
      <Toolbar title="Graph" />
      <svg
        className={styles.canvas}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label="Document graph"
      >
        {graph.edges.map((edge, index) => {
          const from = placement.positions.get(edge.from)
          const to = placement.positions.get(edge.to)
          if (!from || !to) {
            return null
          }
          return (
            <line
              key={`${edge.from}-${edge.to}-${index}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className={edge.broken ? styles.broken : styles.edge}
            />
          )
        })}
        {graph.nodes.map((node) => {
          const position = placement.positions.get(node.id)
          if (!position) {
            return null
          }
          return (
            <g
              key={node.id}
              className={styles.node}
              transform={`translate(${position.x} ${position.y})`}
              onClick={() => open(node.path)}
            >
              <circle r={RADIUS + Math.min(6, node.degree)} />
              <text y={-12}>{node.title}</text>
            </g>
          )
        })}
      </svg>
    </Surface>
  )
}
