# C4 Level 3 — Indexing Components

How the workspace-wide vocabulary reaches completion. Three domains take part
and none of them knows the other two; the configuration layer introduces them
(ADR 021).

```mermaid
flowchart TB
  subgraph indexer["@xmled/indexer — the indexing domain"]
    facade["IndexerFacade<br/><i>scan · refresh · forget · terms · status</i>"]
    service["IndexingService<br/><i>whole-corpus scan, per-resource refresh</i>"]
    store["InMemoryIndexStore<br/><i>counts per kind and scope</i>"]
    source["FileResourceSource<br/><i>walks the workspace root</i>"]
    registry["Registry&lt;IndexContributor&gt;"]
  end

  subgraph bridge["@xmled/app-config — the only layer that knows all three"]
    contributor["EditorVocabularyContributor"]
    vocabulary["IndexedVocabularySource"]
    provider["WorkspaceIndexServiceProvider"]
  end

  subgraph editor["@xmled/editor — the editing domain"]
    extractor["XmlVocabularyExtractor<br/><i>what counts as vocabulary in XML</i>"]
    schema["WorkspaceSchemaProvider<br/><i>corpus ∪ this session</i>"]
    local["IndexedSchemaProvider<br/><i>documents opened and saved here</i>"]
    completion["CompletionService"]
  end

  workspace["WorkspaceFacade<br/><i>saved</i>"]

  facade --> service
  service --> store
  service --> source
  service --> registry

  provider -.->|"registers"| registry
  provider -.->|"binds"| vocabulary
  provider -.->|"subscribes"| workspace
  workspace -->|"a document was written"| facade

  registry --> contributor
  contributor -->|"vocabularyOf(source)"| extractor
  vocabulary -->|"suggest(kind, context)"| facade

  completion --> schema
  schema --> local
  schema -->|"VocabularyIndexPort"| vocabulary
```

## What each arrow costs

| Step                      | When                | Work                            |
| ------------------------- | ------------------- | ------------------------------- |
| `scan()`                  | once, after boot    | one read and parse per document |
| `refresh(path, content)`  | on every save       | one parse, one bucket swap      |
| `suggest(kind, context)`  | on every completion | one map lookup, then a sort     |
| `learn(documentId, tree)` | on open and save    | rebuild of the session index    |

## Rules the picture encodes

- The arrow from `editor` to `indexer` does not exist. Both point at adapters
  owned by `config`.
- The index is the only thing that scans; the editor is the only thing that
  understands markup. Neither borrows the other's job.
- Entries are namespaced by their contributor (`xml.element`, `xml.child`,
  `xml.attribute`, `xml.value`), because the index is shared ground.
- Removing `WorkspaceIndexServiceProvider` leaves a working product with
  session-only completion. Nothing else has to change.
