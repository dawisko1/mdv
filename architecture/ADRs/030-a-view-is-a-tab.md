# ADR 030 [Accepted] - A View Is a Tab

Status: Accepted
Since: 2026-08-16

---

## Proposal

The graph is a tab. `TabState` gains an optional `view`, and a tab carrying one
shows whatever the workbench renders for that name instead of a document.
Everything a tab already does — dragging between panels, splitting, closing,
being restored with the session — applies to it unchanged.

## Purpose

The graph was a panel of its own, toggled by a preference, pinned to the right
of the window. It could not be moved, could not sit beside a document, could not
be opened twice, and could not be closed the way everything else closes. It was
a special case, and every future view — settings, search results, a diff —
would have been another one.

## Solves

- The graph is dragged, split, and closed like any other tab, with no code
  written for any of it: the placement capability moves tabs, and it is a tab.
- The `showGraph` preference stops existing. Where the graph is, is where the
  user put it.
- The next view costs a `view` name and a branch in one `switch`.

## Considered & Rejected

- **A second tab list for views** — rejected: it is the special case again,
  with more machinery.
- **A synthetic document behind the graph** — rejected. A tab with a fake
  `documentId` would acquire a buffer, be offered to save, and be counted by
  anything that walks open documents. The absence of a document is the truth
  and should be representable.
- **Modelling views in the workspace domain** — rejected: the workspace would
  have to know what a graph _is_. It knows a tab shows `view: 'graph'` and
  nothing more; the workbench decides what that draws.
- **Leaving the toolbar buttons on a view tab** — rejected: formatting and
  correcting have no meaning without a document. Panel controls — splitting —
  do apply, so the tab bar separates the two.

## Choice

```ts
interface TabState {
  id: string
  documentId: string // empty for a view
  path: string // empty for a view
  title: string
  mode: TabMode
  view?: string // the workbench decides what this draws
}

workspace.openView('graph', 'Graph') // opens, or brings the open one forward
```

## Impact

- `Ctrl+G` opens the graph rather than toggling a panel, and opening it twice
  brings the existing tab forward instead of duplicating it.
- `TabBar` gained `panelActions`, kept apart from `actions`, because splitting
  applies whatever the tab holds and formatting does not.
- Anything walking tabs should now ask whether a tab has a document. `isViewTab`
  exists to make that read as a question rather than as a check for an empty
  string.

## Metadata

| Date       | Author    | Revision | Related                   |
| ---------- | --------- | -------- | ------------------------- |
| 2026-08-16 | Core team | 1        | ADR 015, ADR 016, ADR 028 |
