# ADR 003 [Accepted] - Domain Layering, Facades and Repositories

Status: Accepted
Since: 2026-08-14

---

## Proposal

Structure every domain as `model` → `contracts` → `services` → `repositories` →
`facade`, expose it through a facade and a token set, and forbid any import of
a domain's services from outside that domain.

## Purpose

"Domain logic never spills outside the domain" and "services rely on
repositories, not on entities" need a shape that makes the rule visible in the
file tree, not just in review comments.

## Solves

- A consumer has exactly one entry point per domain: the facade.
- Services are composed from small, single-level functions; the facade is the
  only place where several services meet.
- Persistence stays behind repository interfaces, so the same domain runs on a
  file system, on SQLite or on an HTTP API.
- Cross-domain contact happens through published interfaces
  (`ReferenceIndexPort`, `DocumentGateway`), never through services.

## Considered & Rejected

- **Layer-first folders** (`controllers/`, `services/`, `models/` at the root) —
  rejected: it groups unrelated concepts and makes a domain impossible to
  extract.
- **Anaemic models with logic in services only** — rejected in part: value
  objects carry their own invariants; services carry the processes.
- **Direct domain-to-domain imports** — rejected: it would make the workspace
  domain unusable without the editor, and vice versa.

## Choice

Domain package layout:

```
src/domains/<name>/src/
  model/        value objects, no behaviour beyond invariants
  contracts/    interfaces the domain needs or offers
  services/     one process per class, composed of same-level steps
  repositories/ implementations of the persistence contracts
  facade/       the one public entry point
  tokens.ts     abstractions published to the container
  provider.ts   the only file naming concrete classes
```

## How

- `EditorFacade` composes parser, formatter, completion, diagnostics, outline
  and tag matching; a view calls it and nothing else.
- The workspace domain declares `DocumentGateway` — the narrow slice of editing
  it needs — and the configuration layer binds an adapter over `EditorFacade`.
- The link viewer implements the editor's `ReferenceIndexPort` and registers a
  `DiagnosticProvider`, extending the editor without either side importing the
  other's services.

## Impact

- Two domains that must cooperate need a contract and an adapter, which is more
  ceremony than a direct call. It is what keeps them independently testable.
- Facades grow: they are the seam every feature crosses. When one stops being
  readable, the fix is to split the domain, not to bypass the facade.
- The link viewer does depend on `@xmled/editor` for its parser and models. It
  is an extension of the editor and the dependency points at abstractions, but
  it is the one direction of coupling this ADR accepts.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 002, ADR 004 |
