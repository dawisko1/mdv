# C4 Level 4 — Composition and Wiring

How a window comes to life, and where the abstractions meet their
implementations.

```mermaid
sequenceDiagram
  participant Main as Electron main
  participant Pre as preload
  participant Boot as renderer/bootstrap
  participant IoC as ServiceContainer
  participant WB as Workbench

  Main->>Main: openStorage(userData) → migrate SQLite
  Main->>Main: registerIpcHandlers(files, storage)
  Pre->>Pre: contextBridge.expose("xmled", bridge)
  Boot->>Pre: workspace.root()
  Boot->>IoC: createApplicationContainer({fileSystem, preferences, sessions})
  IoC->>IoC: EditorServiceProvider.register
  IoC->>IoC: LinkViewerServiceProvider.register (overrides ReferenceIndex)
  IoC->>IoC: WorkspaceServiceProvider.register
  IoC->>IoC: boot: diagnostic providers register themselves
  Boot->>IoC: WorkspaceFacade.boot(root) → preferences, files, return point
  Boot->>IoC: LinkFacade.indexWorkspace(root)
  Boot->>WB: <ContainerProvider><Workbench/>
```

## Abstraction to implementation

| Token                              | Desktop binding                        | Test binding                  |
| ---------------------------------- | -------------------------------------- | ----------------------------- |
| `core.file-system`                 | `BridgeFileSystem` → IPC → `fs`        | `MemoryFileSystem`            |
| `core.clock`                       | `Date.now`                             | `FixedClock`                  |
| `workspace.preferences-repository` | `BridgePreferencesRepository` → SQLite | `MemoryPreferencesRepository` |
| `workspace.session-repository`     | `BridgeSessionRepository` → SQLite     | `MemorySessionRepository`     |
| `workspace.documents`              | `EditorDocumentGateway`                | `StubDocumentGateway`         |
| `editor.reference-index`           | `LinkReferenceIndex`                   | `NullReferenceIndex`          |
| `editor.dictionary`                | `MisspellingDictionary`                | any `DictionaryPort`          |

Every row is a line in a provider or in `src/config/container.ts`. Nothing else
in the product names both sides of a row.
