# ADR 001 [Accepted] - Monorepo Layout

Status: Accepted
Since: 2026-08-14

---

## Proposal

Keep every deliverable of the product in one repository, split into `src/apps`
(deployables), `src/packages` (shared libraries), `src/domains` (business
logic), `src/database` and `src/config`, orchestrated by npm workspaces and
Turborepo.

## Purpose

The same editing logic has to run in an Electron window, a browser tab, a
Storybook story and, later, a mobile shell. Publishing and versioning that
logic across repositories would make every change a multi-repository dance.

## Solves

- One version of the domain logic, consumed by every host.
- Atomic changes across a domain and its consumers.
- One toolchain: one ESLint config, one Prettier config, one Jest run.
- A build graph Turborepo can cache instead of rebuilding everything.

## Considered & Rejected

- **Multiple repositories with published packages** — rejected: every domain
  change would need a release, and the desktop app would lag behind the domain.
- **Single application with folders** — rejected: nothing would stop the editor
  from importing Electron, which is exactly the coupling ADR 004 forbids.
- **pnpm or Yarn workspaces** — rejected for now: npm ships with Node and the
  requirement names npm explicitly. Nothing in the layout depends on it.
- **Nx** — rejected: heavier than the project needs; Turborepo covers task
  orchestration and caching without owning the code layout.

## Choice

npm workspaces for resolution, Turborepo for task orchestration. Workspace
packages are consumed **as TypeScript source** (`exports` points at
`src/index.ts`), so libraries need no build step and the apps' bundlers compile
everything once.

## How

- `src/domains/*` hold business logic and depend only on `common`, `ioc` and
  the published contracts of other domains.
- `src/packages/*` hold reusable code with no business meaning.
- `src/apps/*` hold hosts: they wire a container and mount a view.
- `tsconfig.base.json` maps every `@xmled/*` name to its source, and that map is
  reused by Jest and by the bundlers, so module resolution is described once.

## Impact

- Library packages emit no build artefact; a consumer must be able to compile
  TypeScript. Publishing one externally later means adding a build step to it.
- Turborepo caching applies to apps only, which is where the slow work is.
- A dependency cycle between packages is now possible in principle; the
  dependency direction is enforced by review and by the layering in ADR 003.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 003, ADR 011 |
