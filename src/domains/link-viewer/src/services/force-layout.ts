import type { DocumentId } from '@xmled/editor'
import type { GraphLayoutPort } from '../contracts'
import type { DocumentGraph, GraphLayout, NodePosition } from '../model'

const ITERATIONS = 220
const REPULSION = 24_000
const ATTRACTION = 0.02
const DAMPING = 0.85

interface Body {
  readonly id: DocumentId
  x: number
  y: number
  vx: number
  vy: number
}

/**
 * Deterministic force-directed layout.
 *
 * Bodies start in a circle and are relaxed for a fixed number of steps, so the
 * same graph always produces the same picture — which keeps the graph view
 * stable between sessions and makes it testable.
 */
export class ForceLayout implements GraphLayoutPort {
  /** {@inheritDoc GraphLayoutPort.layout} */
  public layout(graph: DocumentGraph, width: number, height: number): GraphLayout {
    const bodies = this.seed(graph, width, height)
    for (let step = 0; step < ITERATIONS; step += 1) {
      this.repel(bodies)
      this.attract(bodies, graph)
      this.integrate(bodies, width, height)
    }
    return {
      positions: new Map<DocumentId, NodePosition>(bodies.map((b) => [b.id, { x: b.x, y: b.y }])),
      width,
      height,
    }
  }

  /** Places the nodes on a circle centred in the viewport. */
  private seed(graph: DocumentGraph, width: number, height: number): Body[] {
    const radius = Math.min(width, height) / 3
    return graph.nodes.map((node, index) => {
      const angle = (2 * Math.PI * index) / Math.max(1, graph.nodes.length)
      return {
        id: node.id,
        x: width / 2 + radius * Math.cos(angle),
        y: height / 2 + radius * Math.sin(angle),
        vx: 0,
        vy: 0,
      }
    })
  }

  /** Pushes every pair of nodes apart. */
  private repel(bodies: readonly Body[]): void {
    for (let i = 0; i < bodies.length; i += 1) {
      for (let j = i + 1; j < bodies.length; j += 1) {
        const left = bodies[i]
        const right = bodies[j]
        if (!left || !right) {
          continue
        }
        const dx = left.x - right.x
        const dy = left.y - right.y
        const distance = Math.max(1, Math.hypot(dx, dy))
        const force = REPULSION / (distance * distance)
        left.vx += (dx / distance) * force
        left.vy += (dy / distance) * force
        right.vx -= (dx / distance) * force
        right.vy -= (dy / distance) * force
      }
    }
  }

  /** Pulls linked nodes together. */
  private attract(bodies: readonly Body[], graph: DocumentGraph): void {
    const index = new Map(bodies.map((body) => [body.id, body]))
    for (const edge of graph.edges) {
      const source = index.get(edge.from)
      const target = index.get(edge.to)
      if (!source || !target) {
        continue
      }
      const dx = target.x - source.x
      const dy = target.y - source.y
      source.vx += dx * ATTRACTION
      source.vy += dy * ATTRACTION
      target.vx -= dx * ATTRACTION
      target.vy -= dy * ATTRACTION
    }
  }

  /** Applies the velocities and keeps the bodies inside the viewport. */
  private integrate(bodies: readonly Body[], width: number, height: number): void {
    for (const body of bodies) {
      body.vx *= DAMPING
      body.vy *= DAMPING
      body.x = clamp(body.x + body.vx, 24, width - 24)
      body.y = clamp(body.y + body.vy, 24, height - 24)
    }
  }
}

/** Keeps a coordinate inside the viewport. */
function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value))
}
