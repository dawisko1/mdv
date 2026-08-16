# ADR 023 [Accepted] - A Domain Publishes Its Abstractions Separately

Status: Accepted
Since: 2026-08-15

---

## Proposal

Every domain has two entry points. `@xmled/<domain>/abstractions` carries the
model, the contracts, the tokens, and the facade as a **type**. `@xmled/<domain>`
additionally carries the provider and every concrete service. Apps and packages
may import only the first; `src/config` may import the second. ESLint enforces
the split.

## Purpose

The container was already the only thing constructing a domain service — but
only by convention. A React view importing `EditorTokens` also had
`XmlFormatter`, `FileDocumentRepository` and `EditorServiceProvider` in scope,
one autocomplete away. The container diagram showed `workbench → editor` and
could not distinguish "asks for an abstraction" from "knows how it is built",
because at the package level there was no difference.

Depending on an abstraction is not the problem — that is the Dependency
Inversion Principle working, and a consumer must name what it asks the container
for. The problem was that the dependency landed on a package whose surface is
mostly unstable, which is the Stable Abstractions Principle read backwards.

## Solves

- A view cannot construct a domain service, because it cannot name one.
- The arrow in the C4 diagram now says which kind of dependency it is.
- Bundles shrink towards what they use: nothing links a formatter or a
  repository into a renderer merely because a token was imported.
- The rule is checked on every lint run rather than remembered.

## Considered & Rejected

- **Resolving everything through the container by string key** — rejected. The
  consumer still needs the interface to use what it gets back, so the type edge
  does not disappear; all that changes is that a wrong key fails at runtime
  instead of at compile time. That is not decoupling, it is discipline removal.
- **A separate `@xmled/<domain>-contracts` package per domain** — rejected as
  four more workspaces, four more `package.json` files and a second place for
  version drift, to express what a subpath export already expresses.
- **Leaving it to code review** — rejected: it is exactly the kind of rule that
  holds until the week someone is in a hurry, and nothing would notice.
- **Hiding the facade type too, exposing only interfaces** — rejected as
  ceremony. The facade _is_ the domain's interface (ADR 003); exporting it as a
  type says "you receive one of these", which is the honest statement.

## Choice

```ts
// src/domains/editor/src/abstractions.ts
export * from './model'
export * from './contracts'
export * from './tokens'
export type { EditorFacade } from './facade/editor-facade'
```

```jsonc
// package.json
"exports": {
  ".": "./src/index.ts",
  "./abstractions": "./src/abstractions.ts"
}
```

The full entry point re-exports `./abstractions`, so `config` keeps importing
one name and nothing is duplicated.

The workspace domain draws one further line: `isLeaf` and `isDirty` are
questions about a value object and belong to the model, while `splitPanel` and
`moveTab` are the domain changing its own state and stay behind the full entry
point. A view that can call `moveTab` can move a tab without the facade ever
knowing it happened.

## How

```
src/apps/**      ─┐
src/packages/**  ─┴─→  @xmled/<domain>/abstractions     tokens · contracts · model
                                                         (no constructible service)
src/config/**    ────→  @xmled/<domain>                 + provider + services
```

ESLint's `no-restricted-imports` names the four domains under `src/apps/**` and
`src/packages/**`, exempting `*.test.*` — a test may build a real container and
often should (ADR 010).

## Impact

- 37 import statements across the apps and the workbench now name
  `/abstractions`. No logic changed; the diff is entirely module specifiers.
- Each domain gains one file and one `exports` entry, plus a path in
  `tsconfig.base.json` and an alias in the three bundler configs. The subpath
  alias must be declared **before** the bare name — Vite matches in order.
- A new domain has one more checklist step, recorded in
  [adding a domain](../devnotes/adding-a-domain.md).
- `@xmled/api-domain` is left alone: it has no consumer outside `config` and the
  API app, and inventing a surface for a boundary nobody crosses would be
  ceremony.

## Metadata

| Date       | Author    | Revision | Related                   |
| ---------- | --------- | -------- | ------------------------- |
| 2026-08-15 | Core team | 1        | ADR 002, ADR 003, ADR 021 |
