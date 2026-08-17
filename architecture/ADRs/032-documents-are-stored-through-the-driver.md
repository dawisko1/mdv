# ADR 032 [Accepted] - Documents Are Stored Through the Driver

Status: Accepted
Since: 2026-08-17

---

## Proposal

The API stores documents the way it stores accounts: a `DocumentRepository`
contract in the API domain, a `DocumentService` holding the rules behind a
`DocumentFacade`, and a repository in `@xmled/database` that speaks only to
`PersistenceDriver`. No engine is named above the composition root.

## Purpose

`DocumentsController.list` answered every request with a hardcoded empty array
and `save` echoed the body back without storing it. The browser's `PUT`
returned 200, the reload came back empty, and nothing failed anywhere along the
way — the worst shape a defect can take.

## Solves

- Creating a file in the web app did nothing, silently.
- There was no way to delete a document, so a move copied and left the original.
- Ownership was unenforced because there was nothing to enforce it over.

## Considered & Rejected

- **Write SQL in the controller.** Fastest, and it welds the online product to
  PostgreSQL — the one thing ADR 017 exists to prevent.
- **Store documents on the server's disk.** The server is not the source of
  truth for content (ADR 007); the account's workspace is what the API serves,
  and a disk makes horizontal scaling a migration.
- **Reuse the storage domain's driver on the server.** That driver answers
  "what is at this path"; the API answers "what does this account own". Sharing
  it would have meant carrying a path abstraction into a table.

## Choice

The same layering the accounts already use: contract in the domain, records in
the database package, adapter in the app. `DocumentRepository` takes a
`PersistenceDriver` and calls `driver.collection('documents')`, so the
in-memory driver, SQLite and PostgreSQL all serve the same code. The repository
suite runs against every driver, which is what proves it never learned SQL.

## How

Every method is scoped by the owning account rather than trusting the
identifier, because the identifier is chosen by the client: an unscoped lookup
would hand one account another's document. `DocumentService` owns what a valid
document is — an identifier with no path separator, a path that cannot climb
out of the workspace — and refuses with typed errors the HTTP boundary maps to
404 and 422.

`HttpStorageDriver` was corrected to match: it sends the workspace-relative
path the API stores, escapes separators so a nested document's identifier
survives a URL segment, and writes a marker so an empty folder can exist at all
in a store where a folder is only the shape of a path.

## Impact

- Documents now occupy the `documents` table the migration already created.
- A document identifier reserves `~` as the escaped path separator.
- An empty folder in a browser workspace is a `.keep` document; the driver hides
  it from listings, and any other client of the API will see it.
- The API's OpenAPI document carries the examples and error shapes, which is
  what the reference page renders.

## Metadata

| Date       | Author | Revision | Related          |
| ---------- | ------ | -------- | ---------------- |
| 2026-08-17 | claude | 1        | ADR 017, ADR 024 |
