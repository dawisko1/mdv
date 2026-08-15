# ADR 012 [Accepted] - Documentation with TSDoc, TypeDoc and TSOA

Status: Accepted
Since: 2026-08-14

---

## Proposal

Document every exported symbol with TSDoc, generate the reference with TypeDoc
into the `docs` app, and generate the HTTP reference separately with TSOA into
`api_docs`.

## Purpose

The requirement asks for full TSDoc on every function and for generated
documentation. Documentation that lives away from the code is documentation
that goes stale.

## Solves

- Every parameter and return value is described where it is declared.
- The reference is regenerated from source, so it cannot drift.
- The HTTP surface is described by the controllers themselves, not by a
  hand-written OpenAPI file.
- Editors show the same text as the published reference on hover.

## Considered & Rejected

- **A hand-written documentation site** — rejected: it duplicates signatures and
  falls behind within a sprint.
- **JSDoc syntax** — rejected: TSDoc is the TypeScript-native standard and the
  ESLint plugin can enforce it.
- **One generator for both the library and the HTTP reference** — rejected:
  TypeDoc describes types, TSOA describes routes; they answer different
  questions for different readers.

## Choice

- `eslint-plugin-tsdoc` warns on malformed comments;
  `@typescript-eslint/explicit-module-boundary-types` keeps signatures explicit.
- TypeDoc reads the package entry points listed in `typedoc.json` and writes
  into `src/apps/docs/public/api`.
- TSOA reads the API controllers and writes an OpenAPI document plus routes
  into `src/apps/api_docs/generated`.

## How

```bash
npm run docs                       # TypeDoc → the docs app
npm run generate --workspace=@xmled/api-docs   # TSOA → OpenAPI
```

Both outputs are generated and therefore git-ignored; the sources of truth are
the comments and the controllers.

## Impact

- Every exported symbol needs a comment, which is friction on small helpers and
  the reason `packages/common` is kept small.
- `notDocumented` validation in TypeDoc turns a missing comment into a warning
  during generation.
- Generated folders must stay ignored, or they will produce noisy diffs.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 001, ADR 010 |
