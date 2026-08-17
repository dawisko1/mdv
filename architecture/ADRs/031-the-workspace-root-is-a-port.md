# ADR 031 [Accepted] - The Workspace Root Is a Port

Status: Accepted
Since: 2026-08-17

---

## Proposal

The path of the open workspace is an abstraction, `WorkspaceRootPort`, bound
once at `CoreTokens.WorkspaceRoot`. Everything that needs a root asks for it
instead of holding one. Opening a folder moves that single object, and a
`WorkspaceIndexed` event announces when every index has caught up.

## Purpose

Three providers each took the root as a constructor string: the editor, so a
document identifier could be made relative to it; the indexer, so a corpus scan
knew where to start; the workspace itself. A string captured at container
construction cannot change, and opening a second folder therefore changed the
file tree and nothing else.

## Solves

- The graph and the vocabulary described the folder opened _before_ the current
  one, so two workspaces were drawn as one and neither could be seen alone.
- A rescan walked the start-up folder whatever the user had opened since.
- An identifier resolved against the old root, so a document of the new
  workspace could not be opened by its identifier at all.

## Considered & Rejected

- **Rebuild the container on open.** Honest, and it throws away every open tab,
  the undo history and the session. Opening a folder is not restarting.
- **Let the indexer subscribe to `RootOpened` and relocate itself.** Puts the
  same "where am I" state in each domain that needs it, and each has to be
  remembered separately when a fourth appears.
- **Read the root from the workspace domain.** Would make the editor and the
  indexer depend on a sibling domain to answer a question that is not about
  workspaces at all.

## Choice

One port, in `@xmled/common` beside the other boundaries, bound in the
composition layer. `asRootPort` accepts a plain path so a host or a test that
opens exactly one workspace still passes a string.

## How

`OpenWorkspaceRoot` holds the current path and is bound at
`CoreTokens.WorkspaceRoot`. `WorkspaceIndexServiceProvider` — the configuration
layer, the only one allowed to know every domain — subscribes to `RootOpened`,
moves the holder, re-indexes, and publishes `WorkspaceIndexed`.

A full sweep now _replaces_ what it holds rather than adding to it:
`LinkRepository.clear()` and `IndexStore.clear()` run at the start of
`indexWorkspace` and `scan`. That is what a sweep means — the corpus is a
statement about a workspace, not an accumulation across all of them.

## Impact

- Re-indexing is asynchronous and a publisher never waits for its subscribers
  (ADR 027), so `RootOpened` says a folder was chosen and `WorkspaceIndexed`
  says it is ready. Anything that needs the new workspace waits for the second.
- `EditorProviderOptions.workspaceRoot` and `IndexerProviderOptions.root` accept
  a path or a port. The string form is a convenience, not the intended binding.
- A source that is not located — a corpus served over HTTP, say — ignores the
  port entirely; nothing in the contract requires a path.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-17 | claude | 1        | ADR 024, ADR 027 |
