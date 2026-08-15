# ADR 004 [Accepted] - The Editor is Decoupled from the Shell

Status: Accepted
Since: 2026-08-14

---

## Proposal

Electron is scaffolding only. The editing experience lives in
`@xmled/editor` (logic) and `@xmled/workbench` (React views); neither may
import Electron, Node built-ins or `window.xmled`.

## Purpose

The roadmap puts the same product in a browser (phase 2) and on mobile (phase
3). Anything the editor learns about Electron is work to undo twice.

## Solves

- The product runs in any host that can provide a container.
- The editor is testable in Jest with no Electron, no display and no disk.
- Storybook renders real workbench components against stub bindings.

## Considered & Rejected

- **Electron APIs behind a thin utility module** — rejected: a utility is still
  an import, and "thin" erodes with every feature.
- **Node's `fs` in the renderer with `nodeIntegration`** — rejected: it couples
  the product to Node and removes the security boundary Electron recommends.
- **A remote procedure layer generated from the domain** — rejected as
  premature: four ports cover everything the shell owns today.

## Choice

Ports and adapters. The domains depend on `FileSystemPort`, `ClockPort`,
`LoggerPort`, `PreferencesRepository` and `SessionRepository`. Each host binds
its own implementations in the container before mounting the workbench.

## How

```
main process        preload            renderer
------------        -------            --------
node:fs      →  window.xmled.files  →  BridgeFileSystem      → FileSystemPort
SQLite       →  window.xmled.*      →  Bridge*Repository     → workspace ports
                                       createApplicationContainer(...)
                                       <ContainerProvider><Workbench/>
```

`src/apps/desktop/src/renderer/bootstrap.ts` is the whole of the Electron
knowledge in the product; every other file could be dropped into a web app
unchanged.

## Impact

- Every host must implement the ports; the web app will implement them over
  HTTP, mobile over its own storage.
- All file access is asynchronous, because IPC is. The domains were written
  that way from the start.
- The main process cannot call domain services directly; if it ever needs to,
  it builds its own container rather than reaching into the renderer.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 002, ADR 007 |
