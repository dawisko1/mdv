# ADR 010 [Accepted] - Testing Strategy

Status: Accepted
Since: 2026-08-14

---

## Proposal

Put every test next to the code it covers as `*.test.ts(x)`, run them from one
root Jest configuration, keep only shared stubs and fixtures in `tests/`, and
test React through React Testing Library.

## Purpose

The architecture is only worth its ceremony if it pays off in tests: domains
must be testable without a DOM, and views testable without Electron.

## Solves

- A file and its test move together; an untested file is visible in the tree.
- Domain suites run in milliseconds with no I/O, because every boundary is a
  port with an in-memory stub.
- One Jest run covers the whole monorepo, with module resolution taken from
  `tsconfig.base.json` so it can never disagree with the bundlers.
- The workbench is tested as the user meets it: click a file, expect a tab.

## Considered & Rejected

- **A top-level `tests/` mirror of `src/`** — rejected: the mirror rots, and
  distance hides missing coverage.
- **Vitest** — a good fit for a Vite project, but the requirement names Jest and
  the setup is stable; revisit if ESM friction grows.
- **Enzyme or shallow rendering** — rejected: it asserts on implementation.
  React Testing Library asserts on what the user sees.
- **A separate Jest project per package** — rejected: eight configurations to
  keep in step for no gain.

## Choice

Jest with `ts-jest`, `jsdom`, and `@testing-library/react`. `tests/` holds
`MemoryFileSystem`, the in-memory repositories, `FixedClock`,
`StubDocumentGateway`, `RecordingConnection` and the document fixtures — the
things several suites share and nothing else.

## How

- Domain tests build a real container with in-memory bindings, which exercises
  the wiring as well as the logic.
- `workbench.test.tsx` mounts the whole product against those bindings, real
  CodeMirror included; jsdom's missing observers are stubbed once in the Jest
  setup file.
- Tests name behaviour ("reopens the tabs of the previous session"), not
  methods.

## Impact

- jsdom cannot measure layout, so anything depending on real geometry — cursor
  coordinates, virtual scrolling — is out of reach here and belongs to a future
  end-to-end suite.
- `ts-jest` type-checks with `warnOnly`, so a type error fails the typecheck
  script rather than the test run.
- Coverage is collected from domains and packages; apps are covered through the
  workbench suite.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 003, ADR 008 |
