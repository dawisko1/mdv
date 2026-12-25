# mdv

A small desktop editor for a folder of Markdown files: the source in an editor
that understands Markdown, the rendered page beside it, and the links between
files drawn as a graph. It is a Markdown take on XMLED, a little editor for
linked XML documents, and keeps that project's architecture whole
([ADR 041](architecture/ADRs/041-markdown-is-the-document-language.md) says what
changed). A personal tool, shared in case it is useful to someone else.

- **Raw / Split / View** for every document: source, source and preview side by
  side (the preview follows your scrolling), or the preview alone.
- **Links between notes** — `[[notes/guide#Intro]]` or `[text](guide.md#intro)` —
  with completion of note names and headings, broken links underlined, and a
  graph of the whole folder. Renaming or moving a note rewrites the links to it.
- **An editor that knows Markdown**: lists continue on Enter, sections and code
  blocks fold, code fences pair up, Ctrl+B / Ctrl+I / Ctrl+K for bold, italic
  and links, `#tags` and code-block languages complete across the folder.
- **Outline** of headings, **problems** list, **format** (one bullet style, blank
  lines around headings and code, no trailing spaces) and **fix all** for typos
  and repeated words.
- Tabs, split panels, a file tree with drag and drop, a command palette
  (Ctrl+P), light and dark themes.
- Opens `.md` files from Explorer or the Linux file manager, in their folder;
  reopens the folder you had open last time.

## Install

There are no published releases yet: both installers build from source, so
you need [Node.js](https://nodejs.org/) 20 or later and `npm install` first.

### Windows

```powershell
npm install
```

```powershell
.\install.ps1
```

Installs per user to `%LOCALAPPDATA%\Programs\mdv` (no admin), adds a
Start-menu entry and registers mdv for `.md` and `.markdown`. Then right-click any `.md` → **Open with** → **MDV** → _Always use this
app_. `.\install.ps1 -Uninstall` removes it. The build is not code-signed, so
Windows SmartScreen may warn the first time.

### Linux (x64)

The Linux build is made on Windows:

```powershell
.\build-linux.ps1
```

It writes `dist/builds/desktop/<version>/mdv-<version>-linux-x64.tar.gz`. On
the Linux machine, unpack it and run the installer:

```bash
./install.sh
```

It installs to `~/.local/share/mdv` (no root), adds a menu entry, links
`~/.local/bin/mdv` and makes mdv the default app for Markdown files.
`./install.sh --uninstall` removes it. Tested on Fedora.

## Using it

Start mdv on its own and it opens the folder you last had open, or on the first
run `Documents/mdv-workspace` with two linked example notes. Open a `.md` file
from the file manager and its folder becomes the workspace.

| Keys                           | Does                                                                           |
| ------------------------------ | ------------------------------------------------------------------------------ |
| `Ctrl+1` / `Ctrl+2` / `Ctrl+3` | Raw / Split / View                                                             |
| `Ctrl+E`                       | switch between View and Split                                                  |
| `Ctrl+Shift+O`                 | outline of headings                                                            |
| `Ctrl+P`                       | command palette                                                                |
| `Ctrl+B` / `Ctrl+I` / `Ctrl+K` | bold / italic / link, in the editor (elsewhere `Ctrl+B` toggles the file tree) |
| `Ctrl+S` / `Ctrl+Shift+S`      | save / save all                                                                |
| `Shift+Alt+F`                  | format the document                                                            |
| `Ctrl+\`                       | split the panel                                                                |

### Writing links

```markdown
See [[guide#Introduction]], or [the guide](guide.md#introduction).
```

A wiki link names a note by its path in the folder, without the extension; an
inline link names it relative to the note it is written in. Anchors are heading
slugs, the way GitHub makes them (`## Getting started` → `#getting-started`), and
`[[guide#Getting started]]` works too. Typing after `[[` or `](` completes
notes and headings. A link to a note that does not exist is underlined and
drawn in the graph as a grey node: click it to create the note.

## Status and known shortcomings

mdv is a personal project, usable day to day on Windows and Fedora, and young.
What to expect:

- **The desktop app is the product.** It is a fork of XMLED, an XML editor
  built as a desktop app, a web workbench with an API and accounts, and a
  mobile app. The web, API, database and mobile parts came along with the fork
  and still pass their tests, but they have not been used since: treat them as
  scaffolding.
- **Images with relative paths do not show in the preview** yet (`![x](pic.png)`).
  Images from the web do.
- **Wiki links resolve by path**, not by note name alone: `[[guide]]` finds
  `guide.md` at the top of the folder, not `notes/guide.md`. Matching a link to
  the nearest file of that name is not implemented.
- **Scroll sync is one way** (editor → preview) and anchored on headings, so a
  long section without headings drifts a little.
- **The split divider is not remembered**, and new tabs open in Raw.
- **The language check is English only**: a list of common misspellings,
  repeated words, sentence capitals and a/an. It is not a full spell checker.
- **Builds:** Windows x64 and Linux x64 only, both built on Windows; macOS has
  not been built or tried. Neither build is signed, and there are no prebuilt
  releases or auto-update.
- **Linux sandbox:** the installer removes Electron's setuid `chrome-sandbox`
  helper (setting it up needs root), so Chromium sandboxes itself with
  unprivileged user namespaces. Fedora allows them. Where they are restricted
  (Ubuntu 23.10 and later, through AppArmor) the installer says so and makes
  the menu entry start mdv with `--no-sandbox`, which works but runs the
  preview without Chromium's sandbox.
- **Task boxes** in the preview are matched to their lines by counting; a box
  in an unusual place (inside an indented code block that the preview shows as
  code, for instance) can make a later box tick the wrong line.
- **Encodings:** UTF-8 and UTF-16 are recognised and kept on save. An old
  single-byte file does not say which code page it uses, so mdv goes by the
  system language, which can be wrong for a file from elsewhere. Very large files
  are always read as UTF-8.
- Very large files (tens of megabytes and up) are opened a window at a time, a
  mode inherited from XMLED and only lightly exercised with Markdown.

Issues and pull requests are welcome.

## Development

```bash
npm install
```

```bash
npm run dev:desktop
```

```bash
npm test
```

`npm test` generates the API's routes first, then runs the whole suite. The
desktop app's SQLite binding is fetched for Electron's ABI by the desktop
`postinstall`; see `src/apps/desktop/README.md` if you upgrade Electron.
Storybook (`npm run storybook`) runs the whole workbench in a browser on
in-memory files, which is the quickest way to work on the interface.

The online stack (PostgreSQL + API + web workbench) runs as containers:

```bash
cp .env.example .env    # set DB_PASSWORD and AUTH_JWT_SECRET
```

```bash
docker compose up --build
```

The workbench is then on <http://localhost:8080> and the API on
<http://localhost:4000>; see the scaffolding note above.

Read [`CLAUDE.md`](CLAUDE.md) for the house rules (it is written for coding
agents and applies to people too), then the
[architecture decision records](architecture/ADRs/README.md). ADRs 001-040 come
from XMLED; [ADR 041](architecture/ADRs/041-markdown-is-the-document-language.md)
is the fork to Markdown. The original single-window viewer that came before
all of this is kept in [`legacy/`](legacy/README.md).

## Where each feature lives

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

## Licence

[MIT](LICENSE), © 2026 Dawid Skowroński. Third-party software and the files
copied into `legacy/` are listed in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
