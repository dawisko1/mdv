# ADR 024 [Accepted] - Storage Is a Domain, and Every Platform Is a Driver

Status: Accepted
Since: 2026-08-16

---

## Proposal

A new domain, `@xmled/storage`, owns what the user does to the shape of their
workspace: opening a folder, creating, renaming, moving and deleting the nodes
inside it. It speaks in **intents** and never in system calls. A driver — one
per platform, all of them in `@xmled/storage-drivers` — turns each intent into
whatever that platform can actually do, and the host mounts the right one.

## Purpose

Two things were wrong. The product could read files and write them, and nothing
else: there was no way to make a folder, rename a document, or move anything.
And the code that touched a real file system lived in the apps — a class in the
desktop main process, another in its renderer, a third in the web app — so
three hosts had three implementations of one idea, none reusable and none
tested together.

Phase 3 and 4 add more places files can live. The seam has to exist before
then, or every new storage means editing every app again.

## Solves

- Create, rename, move and delete, with the rules — legal names, no clobbering,
  no folder inside itself — decided once and unit tested without a disk.
- Every real file system implementation lives in one package, reusable by any
  host that runs on that platform.
- A read-only or partial storage is a first-class citizen: a driver reports its
  {@link StorageCapabilities} and the workbench hides what it cannot offer
  rather than offering it and failing.
- Adding a connected storage in phase 4 is one new driver and one binding.

## Considered & Rejected

- **Extending `FileSystemPort`** — rejected: it is the narrow read boundary the
  editor and the index want, and widening it to eleven methods would force
  every consumer to depend on operations none of them perform. It stays, served
  by an adapter over the domain.
- **Putting the operations in the workspace domain** — rejected: the workspace
  owns tabs, panels and the return point. What a folder is is not its business.
- **A `StorageService` in `packages/common`** — rejected: name rules and move
  legality are business decisions, and business decisions live in a domain.
- **Letting drivers throw and catching in the view** — rejected: "that name is
  taken" is an expected answer, not an exception. Refusals are values
  (`Result<T, StorageRefusal>`), and only genuine failures throw.
- **One package with every driver in one entry point** — rejected: a browser
  bundle would pull `node:fs`, which is exactly how Storybook broke once
  before (ADR 014). The Node driver lives behind `/node` and ESLint enforces
  it.

## Choice

```ts
interface StorageDriver {
  readonly name: string
  readonly capabilities: StorageCapabilities
  list(path): Promise<readonly StorageNode[]>
  read(path): Promise<string>
  write(path, contents): Promise<void>
  createFolder(path): Promise<void>
  remove(path, kind, recursive): Promise<void>
  move(from, to): Promise<void>
  exists(path): Promise<boolean>
  browse?(): Promise<string | null> // only where a picker exists
}
```

Intents — `CreateNodeIntent`, `RenameNodeIntent`, `MoveNodeIntent`,
`DeleteNodeIntent`, `OpenFolderIntent` — are the vocabulary the facade takes,
for the same reason the workspace takes a `Placement` rather than a drag event
(ADR 016). Dragging a file onto a folder produces a `MoveNodeIntent`; so does a
command, and so will a keyboard shortcut.

Paths inside the domain are forward-slashed and compared as strings, so "a
folder cannot be moved into itself" is decidable without asking an operating
system what a path means.

## How

```
FileExplorer  ──drag──▶  MoveNodeIntent
                              │
                    StorageFacade.move()
                              │
                      NodeService: is this legal?      ← rules, no IO
                              │
                       StorageDriver.move()            ← the only system call
                    ┌─────────┴──────────┬─────────────┬──────────────┐
              NodeStorage         BridgeStorage    HttpStorage    MemoryStorage
              (node:fs)           (IPC → main)     (the API)      (a Map)
```

The narrow `FileSystemPort` the editor, the index and the file tree read
through is bound in `config` to an adapter over the storage facade, so those
three domains are untouched and every read is measured by the same instrument.

A file dragged out of the tree carries **two** payloads: a document, so
dropping it on a panel opens it, and a node, so dropping it on a folder moves
it. Where it lands decides which one the drop zone reads.

## Impact

- `RuntimeBindings.fileSystem` becomes `RuntimeBindings.storage`, a
  `StorageDriver`. Every host changed one line; the desktop lost a class from
  its main process and another from its renderer, and the web lost one too.
- The desktop bridge grew four operations and its own folder picker. The
  privilege boundary is unchanged: the main process is still the only side that
  knows a real path, and still the only side that decides what is allowed.
- The storage domain is the first to depend on `@xmled/observability` directly.
  Every operation is measured and every driver call sits in a failure boundary,
  which is what the guidelines ask of a domain that touches the outside world.
- `MemoryStorageDriver` replaces `MemoryFileSystem` inside
  `createInMemoryRuntime`. The runtime used to hand out two independent stores;
  a test could write through the product and read back the version it started
  with, and agree with itself while doing it.

## Metadata

| Date       | Author    | Revision | Related                   |
| ---------- | --------- | -------- | ------------------------- |
| 2026-08-16 | Core team | 1        | ADR 014, ADR 016, ADR 023 |
