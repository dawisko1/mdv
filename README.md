# MDV

An Obsidian-like editor for Markdown notes: a fluid editing surface, a rendered
preview, a document
tree, and a graph built from the links between documents.

The editing product is deliberately independent of the shell that hosts it.
Electron is scaffolding; the same code runs in a browser tab and, later, on a
phone.

---

## Quick start

```bash
npm install
```

```bash
npm run dev:desktop
```

```bash
npm test
```

### Install on Windows

```powershell
.\install.ps1
```

Builds the desktop app, installs it per user to `%LOCALAPPDATA%\Programs\mdv`
(no admin), adds a Start-menu entry and registers it for `.md` files. Then
right-click any `.md` → **Open with** → **MDV** → _Always use this app_. A file
opened that way opens in its folder, so its links and neighbours are there.
`.\install.ps1 -Uninstall` removes it.

### Linux

```powershell
.\build-linux.ps1
```

Builds the Linux x64 app on Windows into
`dist/builds/desktop/<version>/mdv-<version>-linux-x64.tar.gz`. On the Linux
machine, unpack it and run `./install.sh`: it installs to `~/.local/share/mdv`
(no root), adds a menu entry and makes mdv the default app for `.md` files.
`./install.sh --uninstall` removes it.

The desktop app reopens the folder it had open when it last closed. Started
for the first time without a file, it opens on `Documents/mdv-workspace`, seeded on first run with
two linked documents. Its SQLite binding is fetched for Electron's ABI by the
desktop `postinstall`; see `src/apps/desktop/README.md` if you upgrade Electron.

The online stack (PostgreSQL + API + web workbench) runs as containers:

```bash
cp .env.example .env    # set DB_PASSWORD and AUTH_JWT_SECRET
```

```bash
docker compose up --build
```

The workbench is then on <http://localhost:8080> and the API on
<http://localhost:4000>; the API applies its migrations on boot. See
[ADR 013](architecture/ADRs/013-containerised-deployment.md) and the
[deployment diagram](architecture/diagrams/deployment-online-stack.md).

## What works today

| Requirement                        | Where it lives                                                         |
| ---------------------------------- | ---------------------------------------------------------------------- |
| Auto-close brackets, quotes        | `packages/workbench/src/codemirror/extensions.ts`                      |
| Syntax highlighting                | `@codemirror/lang-markdown` (code blocks in their language) + theme    |
| Code-fence pair highlighting       | `domains/editor` `PairMatcher` → `codemirror/matching-pair.ts`         |
| Workspace-wide completion          | `domains/indexer` corpus + `domains/editor` `CompletionService`        |
| English check with squigglies      | `domains/editor` `LanguageChecker` rules → `codemirror/lint-source.ts` |
| Auto-format button                 | `domains/editor` `MarkdownFormatter` (refuses an unclosed code block)  |
| Fix-all button                     | `domains/editor` `QuickFixService` — never guesses at a reference      |
| Folding                            | `domains/editor` `FoldingService` → `codemirror/folding.ts`            |
| Lists continue on Enter            | `domains/editor` `ListContinuationService` → `list-continuation.ts`    |
| Raw / Split / View per tab         | selector in each document, Ctrl+1/2/3, Ctrl+E — `views/document-view`  |
| Rendered preview, follows scroll   | `domains/editor` `MarkdownRenderer` → `views/preview-view.tsx`         |
| Tick task boxes in the preview     | `domains/editor` `TaskListService`                                     |
| Bold / italic / link (Ctrl+B/I/K)  | `codemirror/markdown-commands.ts`                                      |
| Heading outline                    | `domains/editor` `OutlineService` → `views/outline-view.tsx`           |
| Document graph                     | `domains/link-viewer` — `[[doc#heading]]` and `[text](doc.md#heading)` |
| Graph stays current                | events: a file added, moved or saved re-indexes it (ADR 027)           |
| Broken link is a grey node         | click it to create the document it names (ADR 028)                     |
| Draggable, weight-sized graph      | `workbench/src/views/force-graph.tsx` — no graph library               |
| File tree                          | `domains/workspace` `FileTreeService` → `views/file-explorer.tsx`      |
| Command palette                    | `domains/workspace` `CommandRegistry` → `views/command-palette.tsx`    |
| Tabs and split panels              | `domains/workspace` `layout-operations.ts` → `views/panel-tree.tsx`    |
| Drag a file onto a panel or edge   | `domains/workspace` placement module → `workbench/src/dnd`             |
| Drag a tab into another panel      | same placement module — the tab moves, the document is not reopened    |
| Open any folder                    | `domains/storage` — a driver supplies the picker, the domain the rest  |
| New / rename / delete file, folder | `domains/storage` intents → `workbench/src/views/file-explorer.tsx`    |
| Drag a file or folder to move it   | `domains/storage` `MoveNodeIntent` → `workbench/src/dnd/use-node-drag` |
| Profile where the time goes        | `PROFILER_ENABLE=true` — Trace Event JSON for Perfetto (ADR 025)       |
| One document in several tabs       | `domains/workspace` sync module — shared buffer, reconciled on save    |
| Return point across restarts       | `domains/workspace` `SessionService` + SQLite                          |
| Preferences                        | `domains/workspace` `PreferenceService` + SQLite                       |
| Desktop shell                      | `apps/desktop` — main, preload, renderer                               |
| Sign in / register (web)           | `apps/web/src/screens` — real screens, not an HTML stub                |
| Structured logs, traces, timing    | `packages/observability` — `log` · `unsafe` · `measure`                |
| User-facing messages               | `packages/notifications` intents → toasts, corner set by `NOTIFY_EDGE` |

Phase 2 (API, auth, SDK, web) and phase 3 (mobile) are scaffolded with real
contracts and marked in each app's README.

## Layout

```
architecture/     ADRs, C4 diagrams, developer notes
dist/builds/      per-app, per-version build output
src/apps/         desktop, web, api, api_docs, docs, mobile, storybook
src/packages/     common, ioc, ui, workbench, sdk, fakes, observability,
                  events, notifications, storage-drivers, config
src/domains/      editor, link-viewer, indexer, storage, workspace, api
src/database/     schema builder, migrations, entities, seeds
src/config/       application settings and the IoC composition root
tests/            stubs, fixtures — shared test support only
```

Tests live next to the code they cover, as `*.test.ts(x)`.

## Architecture in one page

Everything hangs off one rule: **a concrete class never names another concrete
class.** Abstractions are tokens; `src/config/container.ts` is the single place
that maps a token to an implementation.

```
apps        bind the boundaries of their host, mount a view
  ↓
workbench   React views, CodeMirror adapters — no business rules
  ↓
domains     editor · link-viewer · indexer · storage · workspace · api
            (facades + repositories)
  ↓
ioc/common  container, tokens, ports, helpers
```

- **Facades** are the only entry point into a domain.
- **Repositories** hide storage; a domain never meets a row or a file handle.
  Beneath them a **driver** hides the engine, so the chain is
  `model → application → repository → records → driver → engine` and no
  repository contains SQL (ADR 017). `DB_CLIENT` picks PostgreSQL, SQLite or
  memory without a code change.
- **Providers** are the only files naming concrete classes.
- **Ports** (`FileSystemPort`, `PreferencesRepository`, …) are implemented once
  per host: IPC on the desktop, HTTP in the browser, memory in tests.
- **Storage drivers** are the same idea for the user's files: the storage domain
  issues intents — create, rename, move — and one driver per platform carries
  them out. No app holds file-system code of its own, and a new place for files
  is one driver and one binding (ADR 024).
- **Fakes** (`@mdv/fakes`) implement every port in memory, so Storybook and
  the suites run the real container with no disk and no database. Apps import
  the fakes, never `tests/` (ADR 014).
- **Capability modules** extend a domain that has outgrown its facade: the
  workspace mounts `placement` and `sync` at boot and consumers resolve them by
  token, so features arrive as folders rather than as methods (ADR 015).
- **Observability** is one instrument — `log`, `unsafe`, `measure` — resolved
  from the container and written through a driver, so no package knows whether
  records end up in a console, in JSON or in memory (ADR 019). `LOG_SEVERITY`
  sets the threshold, `PROFILER_ENABLE` keeps the timings as a trace file
  (ADR 025), and every payload is reduced to plain data before it is written,
  so nothing arrives as `[object Object]`.
- **Notifications** are the same idea pointed at the user: the product raises an
  intent, each edge decides whether that is a toast, a status line or a system
  notification (ADR 026).
- **Three lanes** carry everything: a container token when you need a
  collaborator, a facade call when you need something done and want the
  outcome, and the **event bus** when you are announcing a fact and nobody owes
  you an answer. Past tense only, no replies, no load-bearing subscribers
  (ADR 027).

Input libraries stop at the edge. Dragging a file onto a panel is translated by
`workbench/src/dnd` into a `Placement` — a panel, or a panel and one of its
sides — and the workspace only ever sees that, which is why the same call
serves a command or a test (ADR 016).

Read [ADR 002](architecture/ADRs/002-inversion-of-control-container.md) for the
container, [ADR 003](architecture/ADRs/003-domain-layering.md) for the layering
and [ADR 004](architecture/ADRs/004-editor-decoupled-from-shell.md) for why
Electron is only scaffolding. The
[C4 diagrams](architecture/diagrams/c4-level-2-container.md) show the same
picture visually.

## Commands

| Command               | Effect                                               |
| --------------------- | ---------------------------------------------------- |
| `npm run dev:desktop` | Electron app with hot reload                         |
| `npm run dev`         | every app that has a dev server, through Turborepo   |
| `npm test`            | the whole suite (domains, packages, workbench)       |
| `npm run typecheck`   | project-wide TypeScript check                        |
| `npm run lint`        | ESLint, TypeScript recommended + TSDoc               |
| `npm run format`      | Prettier, 100 column wrap                            |
| `npm run docs`        | TypeDoc → `src/apps/docs/public/api`                 |
| `npm run storybook`   | component workshop on port 6006                      |
| `npm run db:migrate`  | apply migrations (`DB_CLIENT` picks sqlite/postgres) |
| `npm run db:rollback` | revert the last batch                                |
| `docker compose up`   | PostgreSQL + API + web as one stack                  |
| `npm run build`       | per-app builds into `dist/builds/<app>/<version>/`   |
| `LOG_SEVERITY=debug`  | verbosity of every host: error, warning, info, debug |

## Conventions

- No `any`. `unknown` when a type is genuinely unknown, narrowed immediately.
- Every exported symbol carries a TSDoc comment; ESLint enforces the syntax.
- A function stays at one level of abstraction and composes named steps.
- React components hold markup and hooks; logic that can move out, moves out.
- Anything reusable and business-free belongs in `packages/common`.
- `.env` holds secrets only; `src/config/*` reads them and nothing else does.
  Configuration resolves on access and `.env` cascades — a file beside an app
  overrides the one at the root, and the real environment beats both (ADR 018).

## Writing links

```markdown
# Guide

## Introduction
```

```markdown
# Notes

See [[guide#Introduction]], or [the guide](guide.md#introduction).
```

A wiki link names a document by its workspace path without the extension; an
inline link names it relative to the document it is written in. Anchors are
heading slugs, as GitHub derives them. Typing after `[[` or `](` completes
documents and headings; a target that does not exist is underlined, and the
graph draws it as a dashed red edge. Moving a document rewrites every link to
it (ADR 037). See [ADR 041](architecture/ADRs/041-markdown-is-the-document-language.md)
for how this fork differs from XMLED; the original single-window viewer lives
in `legacy/`.
