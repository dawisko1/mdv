import type { DocumentId } from '@xmled/editor/abstractions'
import type { GraphLayout, NodePosition } from '@xmled/link-viewer/abstractions'

/** The part of a graph the simulation reads. */
export interface Simulated {
  readonly nodes: readonly { readonly id: DocumentId; readonly degree: number }[]
  readonly edges: readonly { readonly from: DocumentId; readonly to: DocumentId }[]
}

/** How hard nodes push each other apart. */
const REPULSION = 5200

/** How hard an edge pulls its two ends together. */
const SPRING = 0.012

/** Distance an edge is happy at. */
const REST_LENGTH = 62

/** Pull towards the middle, so a detached node does not drift off. */
const GRAVITY = 0.015

/** How far anything may move in a single step. */
const MAX_STEP = 14

/**
 * Relaxes the layout by one step.
 *
 * Three forces, which is all a readable graph needs: nodes push each other
 * apart so labels stop colliding, edges pull their ends together so related
 * documents sit together, and everything drifts gently towards the centre so
 * an unconnected node does not wander off the panel.
 *
 * Pure, and takes the whole state each time: React owns the positions, this
 * owns the arithmetic, and a test can step it without a browser.
 *
 * @param graph - Nodes and edges being laid out.
 * @param positions - Where everything is now.
 * @param bounds - Area to stay inside.
 * @param alpha - How much of the step to apply; falls each frame so the graph
 * settles instead of jittering forever.
 * @param held - Node the user is dragging, which no force may move.
 * @returns The next positions.
 */
export function settle(
  graph: Simulated,
  positions: ReadonlyMap<DocumentId, NodePosition>,
  bounds: Pick<GraphLayout, 'width' | 'height'>,
  alpha: number,
  held: DocumentId | null,
): ReadonlyMap<DocumentId, NodePosition> {
  const centre = { x: bounds.width / 2, y: bounds.height / 2 }
  const forces = new Map<DocumentId, NodePosition>()
  const push = (id: DocumentId, x: number, y: number): void => {
    const current = forces.get(id) ?? { x: 0, y: 0 }
    forces.set(id, { x: current.x + x, y: current.y + y })
  }

  const nodes = graph.nodes.filter((node) => positions.has(node.id))

  for (let i = 0; i < nodes.length; i += 1) {
    const first = nodes[i]
    const a = first && positions.get(first.id)
    if (!first || !a) {
      continue
    }
    push(first.id, (centre.x - a.x) * GRAVITY, (centre.y - a.y) * GRAVITY)

    for (let j = i + 1; j < nodes.length; j += 1) {
      const second = nodes[j]
      const b = second && positions.get(second.id)
      if (!second || !b) {
        continue
      }
      const apart = separation(first.id, second.id, a, b)
      // A floor on the distance: two nodes exactly on top of each other would
      // otherwise divide by zero and fling each other into the next county.
      const distance = Math.max(12, apart.distance)
      const force = REPULSION / (distance * distance)
      const ux = apart.x
      const uy = apart.y
      push(first.id, ux * force, uy * force)
      push(second.id, -ux * force, -uy * force)
    }
  }

  for (const edge of graph.edges) {
    const from = positions.get(edge.from)
    const to = positions.get(edge.to)
    if (!from || !to || edge.from === edge.to) {
      continue
    }
    const dx = to.x - from.x
    const dy = to.y - from.y
    const distance = Math.max(1, Math.hypot(dx, dy))
    const pull = (distance - REST_LENGTH) * SPRING
    const ux = dx / distance
    const uy = dy / distance
    push(edge.from, ux * pull * distance * 0.1, uy * pull * distance * 0.1)
    push(edge.to, -ux * pull * distance * 0.1, -uy * pull * distance * 0.1)
  }

  const next = new Map(positions)
  for (const node of nodes) {
    if (node.id === held) {
      continue
    }
    const position = positions.get(node.id)
    const force = forces.get(node.id)
    if (!position || !force) {
      continue
    }
    const step = clamp(force.x * alpha, force.y * alpha)
    next.set(node.id, {
      x: within(position.x + step.x, bounds.width),
      y: within(position.y + step.y, bounds.height),
    })
  }
  return next
}

/**
 * Direction and distance from one node to another.
 *
 * Two nodes at exactly the same point have no direction to push along, and a
 * zero vector leaves them stacked forever — one dot hiding another, which is
 * what the user actually sees. The tie is broken by their identifiers so the
 * nudge is the same on every frame and in every run, rather than by a random
 * number that would make the layout jitter.
 */
function separation(
  first: DocumentId,
  second: DocumentId,
  a: NodePosition,
  b: NodePosition,
): { x: number; y: number; distance: number } {
  const dx = a.x - b.x
  const dy = a.y - b.y
  const distance = Math.hypot(dx, dy)
  if (distance > 0.01) {
    return { x: dx / distance, y: dy / distance, distance }
  }
  const angle = ((hash(first + second) % 360) * Math.PI) / 180
  return { x: Math.cos(angle), y: Math.sin(angle), distance: 0 }
}

/** A small stable number derived from a pair of identifiers. */
function hash(value: string): number {
  let total = 0
  for (let index = 0; index < value.length; index += 1) {
    total = (total * 31 + value.charCodeAt(index)) % 100_000
  }
  return total
}

/** Caps a step, so one large force cannot teleport a node. */
function clamp(x: number, y: number): NodePosition {
  const magnitude = Math.hypot(x, y)
  if (magnitude <= MAX_STEP) {
    return { x, y }
  }
  return { x: (x / magnitude) * MAX_STEP, y: (y / magnitude) * MAX_STEP }
}

/** Keeps a coordinate on the canvas, leaving room for the label. */
function within(value: number, extent: number): number {
  return Math.max(24, Math.min(extent - 24, value))
}
