# ADR 016 [Accepted] - The Workspace Speaks Placement, Not Drag and Drop

Status: Accepted
Since: 2026-08-15

---

## Proposal

The workspace publishes the intent to _open a document somewhere_ — a
`Placement` naming a panel or one of its edges — and knows nothing about drags.
The gesture lives entirely in the workbench, in one folder that could be
rewritten against any drag library.

## Purpose

Opening a file by dropping it on a panel is a drag feature only in the way it
is expressed. What the product actually does is open a document at a chosen
place, and that is worth stating in a vocabulary a command, a keyboard
shortcut, a test, or a future mobile gesture can use just as well.

## Solves

- The workspace domain has no drag library in its dependency graph, and never
  will: it receives a placement, not an event.
- The rule "within 20 pixels of a side, split along it" is domain logic, unit
  tested against plain numbers with no DOM.
- The same capability drives future callers — "open to the right" from the
  palette is the identical call.
- Swapping the HTML drag API for a library touches `packages/workbench/src/dnd`
  and nothing else.

## Considered & Rejected

- **A `onFileDropped(event)` method on the facade** — rejected: it drags DOM
  types into the domain and ties the rule to one input method.
- **Deciding the split in the React component** — rejected: the 20 pixel rule
  would then be untestable without a browser, and each drop zone could drift.
- **Adopting dnd-kit or react-dnd now** — rejected as unnecessary weight for
  one gesture over a handful of targets. The HTML drag API covers it, and the
  seam means the decision can be revisited without touching the domain.
- **A generic "workspace command bus" taking serialised intents** — rejected as
  indirection; a typed capability is easier to follow and to test.

## Choice

```ts
type Placement =
  | { kind: 'panel'; panelId: string }
  | { kind: 'edge'; panelId: string; edge: 'left' | 'right' | 'top' | 'bottom' }

interface PlacementCapability {
  placementAt(panelId: string, bounds: Bounds, point: Point): Placement
  open(intent: OpenIntent): Promise<TabState | null>
}
```

`Bounds` and `Point` are plain numbers, so the geometry rule stays in the
domain while the DOM measurement stays in the view. The capability is mounted
as a module (ADR 015).

## How

```
FileExplorer          useDocumentDrag   →  writes the path onto the transfer
   │  drag
   ▼
EditorPanel           useDocumentDrop   →  placementAt(bounds, point)  ← domain rule
   │  hover                              →  DropIndicator shows the result
   │  release                            →  placement.open({ path, placement })
   ▼
WorkspaceFacade → placement module → splits if needed, then opens the document
```

Dropping against the left or top edge inserts the new panel _before_ the one
under the pointer, so the document appears on the side the user aimed at.

## Impact

- A document may now be open in several tabs at once; placement opens a new tab
  by default and reuses one only when the caller asks. Tabs of one document
  share a single buffer, so two editors cannot hold different text, and the
  sync capability brings every view to the stored text as a save completes.
- The workbench depends on the browser drag API. In a host without one — React
  Native in phase 3 — the gesture is reimplemented, and the domain call it ends
  in is unchanged.
- `TreeView` grew an optional `draggable` flag and a drag-start callback. It
  still knows nothing about documents: it forwards the event and lets the
  consumer describe the payload.
- A workbench drag carries **only** its private media type, and the drop zone
  handles the gesture in the **capture** phase, claiming it before anything
  inside the panel sees it. Both are required: an editor is a drop target in its
  own right, so a `text/plain` copy of the path would be inserted into the open
  document as prose, and CodeMirror would draw a text cursor while the pointer
  crossed it. Foreign drags are untouched and still land in the editor.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-15 | Core team | 1        | ADR 004, ADR 015 |
