# Architecture decision records

One file per decision, numbered in the order they were taken. To add one, copy
[`000-adr-template.md`](000-adr-template.md) and take the next number.

**About the history.** mdv is a fork of XMLED, an editor for XML documents.
ADRs 001-040 were written for XMLED and are kept as they were: the architecture
they decide (container, domains, drivers, events, large documents) is the one
mdv runs on, but their examples speak of elements, attributes and
`<reference>` links. [ADR 041](041-markdown-is-the-document-language.md) is
the fork itself: what Markdown replaced, piece by piece, and where an older
ADR no longer applies as written (ADR 006 on link syntax; ADR 040's cut rule,
which now cuts on blank lines outside code).

| ADR                                                          | Decision                                              |
| ------------------------------------------------------------ | ----------------------------------------------------- |
| [001](001-monorepo-layout.md)                                | Monorepo Layout                                       |
| [002](002-inversion-of-control-container.md)                 | Inversion of Control Container                        |
| [003](003-domain-layering.md)                                | Domain Layering, Facades and Repositories             |
| [004](004-editor-decoupled-from-shell.md)                    | The Editor is Decoupled from the Shell                |
| [005](005-codemirror-editing-engine.md)                      | CodeMirror 6 as the Editing Engine                    |
| [006](006-reference-links-and-graph.md)                      | References as `<reference to="doc#anchor" />`         |
| [007](007-local-persistence-and-return-point.md)             | SQLite for Preferences and the Return Point           |
| [008](008-css-modules-and-radix.md)                          | CSS Modules with Radix Primitives                     |
| [009](009-laravel-style-migrations.md)                       | Laravel-style Migrations                              |
| [010](010-testing-strategy.md)                               | Testing Strategy                                      |
| [011](011-build-and-distribution.md)                         | Build and Distribution Layout                         |
| [012](012-documentation-with-tsdoc.md)                       | Documentation with TSDoc, TypeDoc and TSOA            |
| [013](013-containerised-deployment.md)                       | Containerised Deployment of the Online Stack          |
| [014](014-fakes-as-a-package.md)                             | Fakes as a Package, Not as Test Support               |
| [015](015-capability-modules-in-domains.md)                  | Capability Modules Inside a Domain                    |
| [016](016-placement-not-drag-and-drop.md)                    | The Workspace Speaks Placement, Not Drag and Drop     |
| [017](017-persistence-driver-layer.md)                       | A Driver Layer Beneath the Repositories               |
| [018](018-configuration-is-read-on-access.md)                | Configuration Is Read on Access, and `.env` Cascades  |
| [019](019-observability-through-a-driver.md)                 | Observability Through a Driver                        |
| [020](020-boundary-errors-and-the-web-gate.md)               | Meaning Survives the Boundary                         |
| [021](021-indexing-is-its-own-domain.md)                     | Indexing Is Its Own Domain                            |
| [022](022-corrections-and-edits-are-domain-decisions.md)     | Corrections and Structural Edits Are Domain Decisions |
| [023](023-domains-publish-abstractions-separately.md)        | A Domain Publishes Its Abstractions Separately        |
| [024](024-storage-is-a-domain-with-drivers.md)               | Storage Is a Domain, and Every Platform Is a Driver   |
| [025](025-profiling-writes-a-trace-file.md)                  | Profiling Is `measure`, Kept                          |
| [026](026-user-facing-messages-are-intents.md)               | What to Tell the User Is an Intent                    |
| [027](027-three-lanes-of-communication.md)                   | Three Lanes: Dependency, Intent, Event                |
| [028](028-the-graph-is-drawn-at-the-edge.md)                 | The Graph Is Drawn at the Edge                        |
| [029](029-colour-is-named-by-intent.md)                      | Colour Is Named by Intent                             |
| [030](030-a-view-is-a-tab.md)                                | A View Is a Tab                                       |
| [031](031-the-workspace-root-is-a-port.md)                   | The Workspace Root Is a Port                          |
| [032](032-documents-are-stored-through-the-driver.md)        | Documents Are Stored Through the Driver               |
| [033](033-capabilities-are-registered-at-runtime.md)         | Capabilities Are Registered at Runtime                |
| [034](034-document-size-chooses-the-strategy.md)             | Document Size Chooses the Loading Strategy            |
| [035](035-browser-settings-are-injected.md)                  | Browser Settings Are Injected, Not Read               |
| [036](036-the-scope-of-an-operation-follows-the-document.md) | The Scope of an Operation Follows the Document        |
| [037](037-moving-a-document-is-a-refactor.md)                | Moving a Document Is a Refactor                       |
| [038](038-a-view-tab-cannot-ask-what-is-active.md)           | A View Tab Cannot Ask What Is Active                  |
| [039](039-huge-mode-is-a-different-data-model.md)            | Huge Mode Is a Different Data Model                   |
| [040](040-a-pass-cuts-where-the-xml-allows.md)               | A Pass Cuts Where the XML Allows                      |
| [041](041-markdown-is-the-document-language.md)              | Markdown is the document language                     |
| [042](042-a-file-stays-the-file-it-was.md)                   | A File Stays the File It Was                          |
