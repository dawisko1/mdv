# ADR 011 [Accepted] - Build and Distribution Layout

Status: Accepted
Since: 2026-08-14

---

## Proposal

Build each application independently and write its artefacts to
`dist/builds/<app>/<version>/`, so a distribution contains only what that
application needs.

## Purpose

The requirement is explicit: the desktop bundle must not carry the server, and
the server build must not carry the desktop. Shared source must not become
shared shipping.

## Solves

- A user installing the desktop app downloads no server code.
- A container image for the API carries no Electron and no renderer.
- Versions sit side by side, so a previous build stays available.
- Artefacts are predictable to script: `dist/builds/desktop/0.1.0/…`.

## Considered & Rejected

- **One `dist/` for the whole monorepo** — rejected: it invites cross-imports
  between deliverables and makes "what ships where" unanswerable.
- **Publishing shared packages to a registry** — rejected for now (ADR 001);
  bundlers tree-shake the source instead.
- **Docker as the only server artefact** — deferred: the API build produces
  plain output first, and an image can wrap it later.

## Choice

Per-app builds with per-app tools: `electron-vite` plus `electron-builder` for
the desktop (`directories.output` points at `dist/builds/desktop/${version}`),
Vite for the web app, `tsc`/`tsup` for the API, TypeDoc for the docs app.

## How

- `turbo run build` walks the app graph; each app writes only under its own
  folder.
- The desktop `files` list in `electron-builder.yml` names `out/**` and the
  native SQLite binding — nothing from `src/apps/api`.
- Because packages are consumed as source, each bundle includes only the parts
  of a shared package it actually imports.

## Impact

- Shared code is compiled once per app, which costs build time and buys
  independence.
- Version numbers come from each app's `package.json`; a release script has to
  bump the app being released.
- Anything that must be identical across apps — the token names, the IPC
  channel list — lives in a shared package rather than being duplicated.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 001, ADR 004 |
