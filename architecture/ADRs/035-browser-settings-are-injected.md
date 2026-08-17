# ADR 035 [Accepted] - Browser Settings Are Injected, Not Read

Status: Accepted
Since: 2026-08-17

---

## Proposal

The config layer reads its settings from an injected object published on
`globalThis.__XMLED_ENV__`, falling back to `process.env`. Each browser build —
web, the desktop renderer, Storybook — fills it at build time from an explicit
allowlist of browser-safe names.

## Purpose

`env()` read `process.env` behind a `typeof process` guard. In a browser there
is no `process`, so the guard returned an empty object and **every** setting fell
back to its default — silently. Changing `LOG_SEVERITY`, `NOTIFY_EDGE`,
`WORKBENCH_EDGE_THRESHOLD` or `PROFILER_ENABLE` in `.env` did nothing to the web
app or the desktop renderer, and nothing said so.

A bundler cannot fix this on its own: `define` rewrites text, and the reads go
through `source()[key]` with a variable key, which there is no text to rewrite.

## Solves

- The deployment settings a browser host reads now come from `.env`.
- `VITE_API_URL` resolves, because each browser build points `envDir` at the
  repository root instead of at its own folder.
- A story is a fair test of the product again: it runs with the product's
  settings rather than with whatever the defaults happen to be.

## Considered & Rejected

- **`define` on `process.env.NAME` for each name.** Only works for literal
  property access. Our reads are dynamic, which is what made the whole thing
  silent in the first place.
- **Shimming `process` in the browser.** Puts a Node-shaped object in a browser
  bundle to satisfy a guard, and invites the next author to reach for something
  else on it that is not there.
- **Reading `import.meta.env` in the config layer.** Ties the layer to Vite, and
  the same layer runs under Jest, `tsx` and esbuild.
- **Injecting the whole environment.** `.env` holds the signing secret, the
  database password and the token pepper. Publishing it into a bundle publishes
  all of it to anyone who opens the developer tools.

## Choice

One named global, filled by an allowlist. The allowlist is the security
boundary, not a tidiness measure: a name reaches a browser only by being written
in `BROWSER_SAFE_KEYS`, and a test asserts nothing on it looks like a credential.

Injected values are consulted _before_ `process.env`, because a host that
injects meant to — the desktop renderer has both, and the injected half is the
deliberate one.

## How

`browserEnvironmentDefine(root)` reads the `.env` cascade with the existing
loader, picks the allowed names, and returns the single `define` entry. It is
Node-only and lives behind its own entry point, so no browser bundle can import
it by accident. Each browser build calls it and sets `envDir` to the repository
root.

## Impact

- Adding a browser-visible setting is two steps: read it in a config module, and
  add its name to `BROWSER_SAFE_KEYS`. Missing the second step is the failure
  this ADR exists to make visible, so the allowlist is tested against the
  settings the workbench actually reads.
- The real environment still wins over a file, so CI and Compose behave as
  before; the injection captures whatever won.
- Values are frozen at build time. A browser bundle cannot re-read `.env`,
  because it has no file system — changing a setting means rebuilding, which for
  a dev server is a restart.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-17 | claude | 1        | ADR 014, ADR 026 |
