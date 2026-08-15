import {
  DEFAULT_EDGE_THRESHOLD,
  type Bounds,
  type PanelEdge,
  type Placement,
  type Point,
} from '../../model'

/**
 * Distance from a point to each side of a rectangle.
 *
 * A point just outside the panel still measures a small distance, so a drop
 * that lands a pixel or two beyond the border is treated as the edge it is
 * nearest to rather than as no target at all.
 */
function distancesTo(bounds: Bounds, point: Point): Record<PanelEdge, number> {
  return {
    left: Math.abs(point.x - bounds.x),
    right: Math.abs(bounds.x + bounds.width - point.x),
    top: Math.abs(point.y - bounds.y),
    bottom: Math.abs(bounds.y + bounds.height - point.y),
  }
}

/**
 * Decides where a document dropped on a panel should land.
 *
 * Within the threshold of a side, the panel is split, and the document opens in
 * the new half; anywhere else it opens in the panel itself. The rule lives in
 * the domain — not in the component that happens to own the pointer — so it is
 * testable without a browser and identical for every consumer.
 *
 * @param panelId - Panel under the pointer.
 * @param bounds - Rectangle of that panel.
 * @param point - Position of the pointer.
 * @param threshold - Edge band width, {@link DEFAULT_EDGE_THRESHOLD} by default.
 * @returns Where the document should be opened.
 */
export function resolvePlacement(
  panelId: string,
  bounds: Bounds,
  point: Point,
  threshold: number = DEFAULT_EDGE_THRESHOLD,
): Placement {
  const distances = distancesTo(bounds, point)
  const nearest = (Object.keys(distances) as PanelEdge[]).reduce((best, edge) =>
    distances[edge] < distances[best] ? edge : best,
  )
  if (distances[nearest] > threshold) {
    return { kind: 'panel', panelId }
  }
  return { kind: 'edge', panelId, edge: nearest }
}
