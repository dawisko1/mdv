# ADR 014 [Accepted] - Fakes as a Package, Not as Test Support

Status: Accepted
Since: 2026-08-15

---

## Proposal

Publish the in-memory implementations of every port as a first-class package,
`@xmled/fakes`, keep only Node-bound doubles in `tests/`, and forbid an
application from importing `tests/`.

## Purpose

Storybook stopped building. It boots the workbench over in-memory boundaries,
which it imported from `tests/` — and once a `node:sqlite` double was added
there, the browser bundle tried to resolve a Node built-in and Rollup failed.

The bug was not the new double; it was the dependency direction. An app that
imports test support inherits everything that folder grows later.

## Solves

- Storybook, and any future demo build of the web app, get a complete runnable
  runtime with no disk, no database and no IPC.
- `tests/` can hold Node-only doubles — a real SQLite engine, a recording
  connection — without threatening any browser build.
- One corpus of sample documents is shared by stories and suites, so what a
  story shows is what the tests assert.
- The fakes are held to the same standard as shipped code: TSDoc, lint, tests.

## Considered & Rejected

- **Aliasing `node:sqlite` to an empty module in the Storybook config** —
  rejected: it hides the coupling and fails again on the next Node import.
- **Splitting `tests/` into `tests/browser` and `tests/node`** — rejected: the
  folder is still test support, and an app importing it is still wrong.
- **Duplicating the in-memory adapters inside the Storybook app** — rejected:
  three copies of a file system fake drift apart, and the web app will want the
  same one for a demo mode.
- **Marking them `devDependencies` only** — rejected: Storybook and a demo
  build are legitimate runtime consumers, so the package is a real dependency
  of those apps.

## Choice

`src/packages/fakes` exports a fake per port — file system, preferences,
sessions, clock, logger, document gateway — a sample workspace, and
`createInMemoryRuntime()`, which returns the exact set of bindings
`createApplicationContainer` expects.

They are _fakes_ in Meszaros' sense: working implementations with a shortcut,
not stubs returning canned answers and not mocks asserting on calls.

## How

```ts
const runtime = createInMemoryRuntime()
const container = await createApplicationContainer(runtime)
await container.resolve(WorkspaceTokens.Facade).boot(runtime.workspaceRoot)
```

That is the whole of the Storybook host. A story therefore exercises the real
container, the real providers and the real domains — only the boundaries are
fake, which is the same substitution the desktop makes with SQLite and IPC.

`tests/index.ts` re-exports the package, so a suite still needs one import
while an app never reaches the Node-only doubles.

## Impact

- The rule "an app must not import `tests/`" is now load-bearing. A test in the
  package asserts that no file under `src/packages/fakes` imports a Node
  built-in, so the failure that started this cannot return silently.
- Fixing the Storybook host uncovered a second defect: two dozen files imported
  their own package barrel (`@xmled/workbench` from inside the workbench),
  creating module cycles that Rollup warns can break execution order. Those are
  now relative imports.
- Anything genuinely needing Node stays in `tests/` and is unavailable to apps
  by design; a browser consumer that needs such a double needs a fake instead.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-15 | Core team | 1        | ADR 002, ADR 010 |
