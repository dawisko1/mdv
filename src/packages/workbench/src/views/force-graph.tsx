import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
} from 'react'
import type { DocumentId } from '@xmled/editor/abstractions'
import type { NodePosition } from '@xmled/link-viewer/abstractions'
import type { GraphRendererProps } from './graph-renderer'
import { settle, type Simulated } from './graph-simulation'
import styles from './force-graph.module.css'

/** Radius of a node with no edges at all. */
const BASE_RADIUS = 5

/** How much a node grows per edge, before the curve flattens it. */
const WEIGHT_SCALE = 3.2

/** Radius no node exceeds, so one hub cannot swallow the panel. */
const MAX_RADIUS = 18

/**
 * How far a pointer may travel between press and release and still count as a
 * click rather than a drag.
 *
 * A press always ends in a release, and a release on a node used to open the
 * document — so arranging the graph kept opening whatever had just been moved.
 * A few pixels of slack also covers the hand tremor of an ordinary click.
 */
const CLICK_SLACK = 4

/**
 * The graph the product ships with: SVG, pointer events, no library.
 *
 * The layout settles by relaxation rather than appearing fully formed —
 * repulsion between nodes, springs along edges, a pull towards the middle —
 * which is what makes a graph feel handled rather than drawn. None of that
 * needs a drawing library; it is arithmetic, and keeping it here means the
 * renderer stays replaceable (ADR 028).
 *
 * @param props - Graph, starting layout, and what the user's clicks mean.
 * @returns The rendered graph.
 */
export function ForceGraph({
  graph,
  layout,
  onOpen,
  onResolve,
  openOn = 'click',
}: GraphRendererProps): ReactElement {
  const [placed, setPlaced] = useState<ReadonlyMap<DocumentId, NodePosition>>(layout.positions)
  const [held, setHeld] = useState<DocumentId | null>(null)
  const [hovered, setHovered] = useState<DocumentId | null>(null)
  const surface = useRef<SVGSVGElement>(null)
  const grabOffset = useRef<NodePosition>({ x: 0, y: 0 })
  const pressedAt = useRef<{ x: number; y: number } | null>(null)
  const dragged = useRef(false)

  const neighbours = useMemo(() => neighbourhood(graph, hovered), [graph, hovered])

  const activate = useCallback(
    (node: { readonly missing: boolean; readonly path: string }): void => {
      if (node.missing) {
        onResolve(node.path)
      } else {
        onOpen(node.path)
      }
    },
    [onOpen, onResolve],
  )

  // Keeps whatever the user arranged and places only what it has not seen.
  useEffect(() => {
    setPlaced((current) => merge(current, layout.positions))
  }, [layout])

  // Relax the layout until it stops moving, then stop: a graph that never
  // settles is a graph nobody can click on.
  useEffect(() => {
    let frame = 0
    let alpha = 1
    const tick = (): void => {
      setPlaced((current) => settle(graph, current, layout, alpha, held))
      alpha *= 0.94
      if (alpha > 0.02) {
        frame = requestAnimationFrame(tick)
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [graph, layout, held])

  /**
   * Maps a pointer to the coordinate space the graph is drawn in.
   *
   * Through the screen matrix rather than by ratio: an SVG letterboxes its
   * viewBox inside an element of a different shape, so the panel's width and
   * height are not the viewBox's, and ratio maths puts the node wherever the
   * mismatch says. That was the drift.
   */
  const pointAt = useCallback(
    (event: ReactPointerEvent<Element>): NodePosition | null => {
      const host = surface.current
      if (!host) {
        return null
      }
      const matrix = host.getScreenCTM?.()
      if (matrix) {
        const point = host.createSVGPoint()
        point.x = event.clientX
        point.y = event.clientY
        const mapped = point.matrixTransform(matrix.inverse())
        return { x: mapped.x, y: mapped.y }
      }
      // No matrix means no layout engine — a test environment. Fall back rather
      // than refuse, so the handlers stay exercisable.
      const bounds = host.getBoundingClientRect()
      if (bounds.width === 0 || bounds.height === 0) {
        return null
      }
      return {
        x: ((event.clientX - bounds.left) / bounds.width) * layout.width,
        y: ((event.clientY - bounds.top) / bounds.height) * layout.height,
      }
    },
    [layout.width, layout.height],
  )

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<SVGSVGElement>) => {
      if (!held) {
        return
      }
      const from = pressedAt.current
      if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > CLICK_SLACK) {
        dragged.current = true
      }
      const point = pointAt(event)
      if (point) {
        // The node keeps the grip it was picked up by, so it does not jump to
        // centre itself under the pointer the moment it is grabbed.
        setPlaced((current) =>
          new Map(current).set(held, {
            x: point.x - grabOffset.current.x,
            y: point.y - grabOffset.current.y,
          }),
        )
      }
    },
    [held, pointAt],
  )

  return (
    <svg
      ref={surface}
      className={styles.canvas}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      preserveAspectRatio="xMidYMid meet"
      role="application"
      aria-label="Document graph"
      onPointerMove={onPointerMove}
      onPointerUp={() => setHeld(null)}
      onPointerLeave={() => {
        setHeld(null)
        setHovered(null)
      }}
    >
      <g className={styles.edges}>
        {graph.edges.map((edge, index) => {
          const from = placed.get(edge.from)
          const to = placed.get(edge.to)
          if (!from || !to) {
            return null
          }
          const lit = neighbours.has(edge.from) && neighbours.has(edge.to)
          return (
            <line
              key={`${edge.from}-${edge.to}-${index}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              className={[
                styles.edge,
                edge.broken ? styles.broken : '',
                hovered ? (lit ? styles.lit : styles.dimmed) : '',
              ].join(' ')}
            />
          )
        })}
      </g>
      {graph.nodes.map((node) => {
        const position = placed.get(node.id)
        if (!position) {
          return null
        }
        const radius = radiusOf(node.degree)
        const near = !hovered || neighbours.has(node.id)
        return (
          <g
            key={node.id}
            className={[
              styles.node,
              node.missing ? styles.missing : '',
              near ? '' : styles.dimmed,
              hovered === node.id ? styles.focused : '',
            ].join(' ')}
            transform={`translate(${position.x} ${position.y})`}
            role="button"
            tabIndex={0}
            aria-label={
              node.missing ? `Create missing document ${node.title}` : `Open ${node.title}`
            }
            onPointerEnter={() => setHovered(node.id)}
            onPointerLeave={() => setHovered(null)}
            onPointerDown={(event) => {
              const point = pointAt(event)
              grabOffset.current = point
                ? { x: point.x - position.x, y: point.y - position.y }
                : { x: 0, y: 0 }
              pressedAt.current = { x: event.clientX, y: event.clientY }
              dragged.current = false
              event.currentTarget.setPointerCapture?.(event.pointerId)
              setHeld(node.id)
            }}
            onClick={() => {
              // A release that ended a drag is not a click. Without this, every
              // rearrangement of the graph opened whatever was just put down.
              if (dragged.current || openOn === 'double-click') {
                return
              }
              activate(node)
            }}
            onDoubleClick={() => openOn === 'double-click' && activate(node)}
            onKeyDown={(event) => event.key === 'Enter' && activate(node)}
          >
            <circle className={styles.halo} r={radius + 4} />
            <circle className={styles.dot} r={radius} />
            <text y={-radius - 6}>{node.title}</text>
          </g>
        )
      })}
    </svg>
  )
}

/**
 * Sizes a node by how connected it is.
 *
 * Square root rather than linear: a document with twenty references is more
 * important than one with two, but not ten times the size, and a linear scale
 * turns one hub into a disc that covers everything else.
 *
 * @param degree - Number of edges touching the node.
 * @returns The radius to draw.
 */
export function radiusOf(degree: number): number {
  return Math.min(MAX_RADIUS, BASE_RADIUS + WEIGHT_SCALE * Math.sqrt(degree))
}

/** The hovered node and everything it touches, or everything when idle. */
function neighbourhood(graph: Simulated, hovered: DocumentId | null): ReadonlySet<DocumentId> {
  if (!hovered) {
    return new Set(graph.nodes.map((node) => node.id))
  }
  const near = new Set<DocumentId>([hovered])
  for (const edge of graph.edges) {
    if (edge.from === hovered) {
      near.add(edge.to)
    }
    if (edge.to === hovered) {
      near.add(edge.from)
    }
  }
  return near
}

/** Adopts new nodes, drops departed ones, leaves the rest where they are. */
function merge(
  current: ReadonlyMap<DocumentId, NodePosition>,
  incoming: ReadonlyMap<DocumentId, NodePosition>,
): ReadonlyMap<DocumentId, NodePosition> {
  const merged = new Map(current)
  let changed = false
  for (const [id, position] of incoming) {
    if (!merged.has(id)) {
      merged.set(id, position)
      changed = true
    }
  }
  for (const id of [...merged.keys()]) {
    if (!incoming.has(id)) {
      merged.delete(id)
      changed = true
    }
  }
  return changed ? merged : current
}
