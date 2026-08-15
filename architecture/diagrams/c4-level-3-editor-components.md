# C4 Level 3 — Components of the Editing Path

Inside the editor domain and the workbench that renders it.

```mermaid
flowchart LR
  subgraph view["@xmled/workbench"]
    surface["EditorSurface<br/><i>a div and a ref</i>"]
    hook["useCodeMirror<br/><i>owns every imperative call</i>"]
    ext["buildEditorExtensions"]
    csource["completion-source"]
    lsource["lint-source"]
    mtag["matching-tag plugin"]
  end

  subgraph facade["Facade"]
    ef["EditorFacade<br/><i>one entry point, caches trees</i>"]
  end

  subgraph services["@xmled/editor services"]
    scanner["XmlScanner<br/><i>error tolerant lexer</i>"]
    parser["XmlParser<br/><i>tolerant tree + diagnostics</i>"]
    formatter["XmlFormatter"]
    completion["CompletionService"]
    schema["IndexedSchemaProvider<br/><i>vocabulary of the corpus</i>"]
    diagnostics["DiagnosticService<br/><i>registry of providers</i>"]
    language["LanguageChecker<br/><i>spelling, repetition, articles</i>"]
    matcher["TagMatcher"]
    outline["OutlineService"]
  end

  repo["FileDocumentRepository"]
  fs[("FileSystemPort")]
  refs["ReferenceIndexPort<br/><i>bound by link-viewer</i>"]

  surface --> hook --> ext
  ext --> csource --> ef
  ext --> lsource --> ef
  ext --> mtag --> ef

  ef --> parser --> scanner
  ef --> formatter --> parser
  ef --> completion --> schema
  completion --> refs
  ef --> diagnostics
  diagnostics --> language
  diagnostics -.->|"registered provider"| links["LinkDiagnosticProvider"]
  ef --> matcher
  ef --> outline
  ef --> repo --> fs
```

## The keystroke path

```mermaid
sequenceDiagram
  actor User
  participant CM as CodeMirror
  participant WB as WorkspaceFacade
  participant ED as EditorFacade
  participant DB as SQLite

  User->>CM: types "<sec"
  CM->>ED: complete(documentId, source, offset)
  ED-->>CM: section, sequence, …
  CM->>WB: edit(documentId, content)
  Note over WB: state replaced, views re-render
  CM->>ED: diagnose(documentId, source) (400 ms debounce)
  ED-->>CM: XML errors + language warnings + broken links
  WB-->>DB: session snapshot (500 ms debounce)
```
