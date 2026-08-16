# ADR 021 [Accepted] - Indexing Is Its Own Domain

Status: Accepted
Since: 2026-08-15

---

## Proposal

Completion draws on an index of the whole workspace, and that index is a domain
of its own — `@xmled/indexer` — that knows nothing about XML, documents, or the
workspace. It scans a corpus of _resources_, lets registered _contributors_
extract _entries_ from them, and answers _queries_. The editor teaches it what
XML vocabulary is; the configuration layer introduces the two.

## Purpose

Completion used to propose only what the open document contained, which is
useless in the case it exists for: writing a new document in the shape of the
existing ones. Reading the whole workspace fixes that, but the reading itself is
not an editing concern — nothing about "scan a corpus, count terms, answer
prefix queries" belongs to a domain that parses markup.

## Solves

- Completion proposes elements, attributes, and values from every document of
  the workspace, including files never opened in this session.
- The index is generic. Search, backlink counting, or a tag cloud would add a
  contributor rather than a second scanner.
- The workspace domain is untouched: it does not own the index, and does not
  know one exists.
- Re-indexing is per resource, so saving a document costs one parse rather than
  a rescan, and a renamed element stops being proposed as soon as it is saved.

## Considered & Rejected

- **Extending the workspace domain with an index** — rejected, and explicitly so:
  the workspace already owns tabs, panels, preferences, and the return point.
  Indexing has nothing to do with any of them.
- **Extending the editor's `SchemaIndex` to walk the file system** — rejected:
  the editing domain would gain a corpus, a scan schedule, and a storage
  boundary, none of which are editing concerns.
- **An XML-aware index** — rejected: it would have to be replaced the first time
  anything other than markup is indexed. The contributor seam costs one
  interface and removes that ceiling.
- **The editor depending on `@xmled/indexer` directly** — rejected: it is a
  cross-domain import. Each side declares what it needs and the configuration
  layer adapts (ADR 003).
- **Scanning during `boot`** — rejected: opening a large workspace would block
  the window. The scan is an explicit post-boot step the host chooses to run.

## Choice

```ts
interface ResourceSource {
  list(): Promise<readonly IndexedResource[]>
  read(resource: IndexedResource): Promise<string>
  describe(locator: string): IndexedResource
}

interface IndexContributor {
  readonly id: string
  extract(resource: IndexedResource, content: string): readonly IndexEntry[]
}

interface IndexEntry {
  readonly kind: string // what the contributor decided this is
  readonly term: string
  readonly context?: string // the scope it was seen in
  readonly weight?: number
}
```

`IndexerFacade` is the only entry point: `scan`, `refresh`, `forget`, `terms`,
`suggest`, `status`, and a `changes` stream. `IndexerServiceProvider` is the
only file naming a concrete implementation, and binds a file-backed corpus by
default.

## How

Three domains, none aware of the other two, joined by one provider in the
configuration layer:

```
EditorFacade.vocabularyOf(source)        the editor knows what XML vocabulary is
        │
        ▼  EditorVocabularyContributor        (config adapter)
IndexerFacade.scan()                     the index knows how to count and query
        │
        ▼  IndexedVocabularySource            (config adapter)
EditorTokens.VocabularyIndex             completion reads the corpus back
        ▲
        │  WorkspaceFacade.saved
WorkspaceIndexServiceProvider            a saved document refreshes its entries
```

The editor's own `SchemaProvider` merges the corpus with the vocabulary of the
documents handled in this session, so markup typed a minute ago and never saved
still completes. Without an index installed the corpus half is empty and the
behaviour is exactly what it was before.

Entry kinds are namespaced by the contributor that owns them — `xml.element`,
`xml.child`, `xml.attribute`, `xml.value` — because the index is shared.

## Impact

- A fourth domain, and a fourth provider in `container.ts`. It boots last: it is
  the one that wires three others together.
- `indexWorkspaceGraph` now primes both the link graph and the vocabulary index.
  A host that skips it gets session-only completion rather than an error.
- The corpus is read into memory. For workspaces of the size this product
  targets that is a few hundred kilobytes of counted terms; a workspace large
  enough to hurt would want a persistent store behind `IndexStore`, which is a
  binding change and nothing more.
- `LocalVocabulary.learn` takes a document identifier, so teaching the same
  document twice replaces its contribution instead of accumulating.

## Metadata

| Date       | Author    | Revision | Related                   |
| ---------- | --------- | -------- | ------------------------- |
| 2026-08-15 | Core team | 1        | ADR 002, ADR 003, ADR 015 |
