# ADR 028 [Accepted] - The Graph Is Drawn at the Edge

Status: Accepted
Since: 2026-08-16

---

## Proposal

The link viewer answers what the graph _is_ — nodes, edges, weights, what is
missing — and never how it looks. Drawing happens behind
`GraphTokens.Renderer`, an optional binding. Without one the workbench draws
its own SVG; with one an edge supplies anything it likes, including a graph
library.

## Purpose

Two requirements pulled in opposite directions: the graph should be
interactive, and no drawing library may be coupled to. A renderer seam settles
both — interactivity is a property of whatever draws, and what draws is
replaceable.

## Solves

- Nodes can be dragged, and are sized by how connected they are.
- A document that is referred to but never written is a node, not an absence.
  Leaving it out is how a broken link survives: the picture looked complete.
- An edge that needs force simulation, clustering, or ten thousand nodes binds
  a renderer without the domain, the panel, or any other host changing.
- The product ships with no graph library at all.

## Considered & Rejected

- **Taking on d3-force or cytoscape now** — rejected, and this is the pushback
  worth recording. Dragging is a pointer handler; weight is `r = f(degree)`.
  A library would add a bundle, a second model of the graph to keep in step
  with ours, and a dependency in the one place the requirements said not to
  couple. The seam means the decision can be revisited by an edge, at any time,
  without touching this.
- **Rendering inside the link viewer domain** — rejected: a domain that renders
  cannot serve a host that renders differently, and phase 3 is a host that
  renders differently.
- **Letting the renderer resolve facades itself** — rejected: it would put
  product knowledge in the swappable part, so every replacement would have to
  reimplement it. A renderer receives a graph and reports intents.
- **Re-laying the graph out on every change** — rejected: a node the user
  dragged somewhere meaningful must stay there. New nodes take a computed
  position, placed nodes keep theirs.

## Choice

```ts
interface GraphRendererProps {
  graph: DocumentGraph // includes nodes with `missing: true`
  layout: GraphLayout // starting positions only
  onOpen: (path: string) => void
  onResolve: (path: string) => void // create the missing document
}
```

Node radius is `min(18, 5 + 3.2 * √degree)`. Square root rather than linear,
because a document with twenty references matters more than one with two but
not ten times as much, and a linear scale turns one hub into a disc covering
everything else.

A missing node carries the path the document _would_ occupy — derived from the
identifier and the folder its referrers share — which is what makes creating it
one click rather than a dialogue.

## How

```
link-viewer            workbench                     edge (optional)
DocumentGraph  ──▶  GraphView  ──▶  GraphTokens.Renderer ?? ForceGraph
                        │                    │
                    onOpen ────────▶ workspace.openPath
                    onResolve ─────▶ storage.create   ← intent, ADR 024
                                          │
                                     node.created     ← event, ADR 027
                                          │
                                     graph re-indexes, message raised
```

Clicking a missing node ends in a `create` intent to the storage domain and
nothing else: the graph writes no files, and the notification appears because
something subscribed, not because the click site asked for one.

## Impact

- `GraphNode` gained `missing`. Every consumer that counted nodes now counts
  the referred-to-but-unwritten ones too, which is the point.
- The graph redraws whenever the link index changes, and the index now changes
  whenever the workspace does (ADR 027).
- `GraphView` keeps dragged positions across re-indexes and only places nodes
  it has not seen before.

## Metadata

| Date       | Author    | Revision | Related                   |
| ---------- | --------- | -------- | ------------------------- |
| 2026-08-16 | Core team | 1        | ADR 006, ADR 024, ADR 027 |
