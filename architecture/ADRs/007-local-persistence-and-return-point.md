# ADR 007 [Accepted] - SQLite for Preferences and the Return Point

Status: Accepted
Since: 2026-08-14

---

## Proposal

Store desktop preferences and the return point — the tabs, panels and carets to
restore on the next launch — in a SQLite database owned by the main process,
behind the `PreferencesRepository` and `SessionRepository` contracts.

## Purpose

"Reopening the app returns the user where they left off" is a functional
requirement. It needs durable local state that survives a crash and never
corrupts the documents themselves.

## Solves

- Reopening restores the layout, the open tabs and the caret of each document.
- Preferences survive upgrades, one row per key, so a new setting cannot
  invalidate the stored ones.
- Documents stay plain files: the database holds no content, only state.

## Considered & Rejected

- **A JSON file in the user data directory** — rejected: a half-written file
  after a crash loses everything, and concurrent windows would race.
- **`localStorage`** — rejected: renderer-owned, easy to clear, and unavailable
  to the main process, which is where the data belongs.
- **`electron-store`** — rejected: it is the JSON file option with a wrapper,
  and the server already needs a SQL story.
- **Storing document contents too** — rejected: the workspace is a folder of
  files the user also edits with other tools; the database must not shadow it.

## Choice

SQLite through `better-sqlite3` in the main process, reached from the renderer
over IPC. Two tables: `preferences` (scope, key, JSON value) and `sessions`
(workspace root, JSON snapshot, timestamp).

## How

- `WorkspaceFacade` debounces a snapshot 500 ms after any layout change, and
  flushes one on `pagehide`, so an abrupt exit loses at most the last moment.
- `SessionService.restore(root)` returns the snapshot only when it belongs to
  the workspace being opened.
- Documents whose file disappeared between runs are dropped from the restored
  layout instead of failing the boot.

## Impact

- `better-sqlite3` is a native module: it must be rebuilt for Electron's ABI at
  packaging time, and the driver is injected rather than imported so nothing
  else in the monorepo depends on that build.
- The snapshot embeds the panel layout shape; changing that shape needs a
  tolerant read, which is why a failed parse yields `null` rather than an error.
- The web app will implement the same two contracts over HTTP, and the
  workspace domain will not notice.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 004, ADR 009 |
