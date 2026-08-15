# C4 Level 3 — Components of the Workspace

The workspace domain, its mounted capabilities, and the drag edge that drives
them.

```mermaid
flowchart TB
  subgraph edge["@xmled/workbench — the gesture lives here"]
    tree["FileExplorer<br/><i>rows marked draggable</i>"]
    drag["useDocumentDrag<br/><i>writes the path on the transfer</i>"]
    drop["useDocumentDrop<br/><i>the only file that knows a drag API</i>"]
    indicator["DropIndicator<br/><i>previews the resulting split</i>"]
    panel["EditorPanel<br/><i>the drop zone</i>"]
  end

  subgraph domain["@xmled/workspace"]
    facade["WorkspaceFacade<br/><i>mount · capability · core operations</i>"]

    subgraph modules["modules — mounted at boot (ADR 015)"]
      placement["placement<br/><i>PlacementCapability</i>"]
      policy["resolvePlacement<br/><i>the 20px rule, pure</i>"]
      sync["sync<br/><i>DocumentSyncCapability</i>"]
    end

    opener["DocumentOpener<br/><i>shared: put a document in a panel</i>"]
    ops["layout-operations<br/><i>addTab · splitPanel(before|after)</i>"]
    store["WorkspaceStore<br/><i>the one mutable cell</i>"]
  end

  gateway[("DocumentGateway<br/><i>towards the editing domain</i>")]

  tree --> drag
  panel --> drop
  drop --> indicator
  drop -->|"placementAt(bounds, point)"| placement
  drop -->|"open({ path, placement })"| placement

  facade -->|mounts| placement
  facade -->|mounts| sync
  placement --> policy
  placement --> ops
  placement --> opener
  sync -->|"on saved"| store
  facade --> opener
  opener --> gateway
  opener --> ops
  ops --> store
  facade --> store
```

## What the boundary buys

The domain receives a `Placement` — a panel, or a panel and one of its edges.
It never sees a pointer, an event or a library. The same capability is what a
command or a keyboard shortcut would call, and the 20 pixel rule is a pure
function tested without a DOM.

## Dropping a file

```mermaid
sequenceDiagram
  actor User
  participant FE as FileExplorer
  participant DZ as useDocumentDrop
  participant PL as placement capability
  participant ST as WorkspaceStore

  User->>FE: starts dragging guide.xml
  FE->>FE: transfer carries the path
  User->>DZ: moves over a panel
  DZ->>PL: placementAt(panelId, bounds, point)
  PL-->>DZ: { kind: 'edge', edge: 'left' }
  DZ-->>User: indicator fills the left half
  User->>DZ: releases
  DZ->>PL: open({ path, placement })
  PL->>ST: splitPanel(before) then addTab
  ST-->>User: the document appears on the left
```

## One document, several tabs

Tabs address a document by identifier and share a single buffer, so two views
of one file cannot diverge — there is only one text to disagree about. The sync
capability closes the remaining gap: as a save completes it brings that buffer
to the text that actually reached storage (formatting on save, for instance)
and announces the revision, so every tab shows the stored document before the
save call returns.
