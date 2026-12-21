# C4 Level 2 — Containers

The deployable and shared units of the monorepo, and how they depend on each
other. Arrows point from the dependant to the dependency.

Two kinds of arrow reach a domain, and the difference is the whole point:

- **`--abstractions-->`** — the dependant sees `@mdv/<domain>/abstractions`:
  value objects, interfaces, tokens, and the facade as a _type_. It asks the
  container for an implementation and cannot name one. ESLint enforces this
  (ADR 023).
- **`==implementation==>`** — the dependant sees the full entry point, including
  the provider and every concrete service. Only `config` is allowed here,
  because composing the product is exactly its job.

```mermaid
flowchart TB
  subgraph apps["src/apps — deployables"]
    desktop["desktop<br/><i>Electron: main, preload, renderer</i>"]
    web["web<br/><i>Vite SPA, phase 2</i>"]
    api["api<br/><i>Express + TSOA, phase 2</i>"]
    mobile["mobile<br/><i>React Native shell, phase 3</i>"]
    storybook["storybook<br/><i>component workshop</i>"]
    docs["docs<br/><i>generated TSDoc reference</i>"]
  end

  subgraph packages["src/packages — shared"]
    workbench["workbench<br/><i>React views, CodeMirror adapters</i>"]
    ui["ui<br/><i>CSS modules + Radix primitives</i>"]
    sdk["sdk<br/><i>typed API client</i>"]
    ioc["ioc<br/><i>container, tokens, providers</i>"]
    common["common<br/><i>helpers and ports</i>"]
    storagedrivers["storage-drivers<br/><i>node · bridge · http · memory</i>"]
  end

  subgraph domains["src/domains — business logic"]
    editor["editor<br/><i>scan, parse, format, complete, lint, fix</i>"]
    links["link-viewer<br/><i>references, graph, backlinks</i>"]
    indexer["indexer<br/><i>corpus scan, contributors, term queries</i>"]
    storage["storage<br/><i>folders and nodes: open, create, rename, move</i>"]
    workspace["workspace<br/><i>tabs, panels, commands, session</i><br/><i>+ mounted modules: placement, sync</i>"]
    apidomain["api domain<br/><i>accounts and authentication</i>"]
  end

  config["config<br/><i>settings + container composition</i>"]
  database["database<br/><i>schema builder, migrations, SQL repositories</i>"]

  desktop --> workbench
  desktop --> config
  desktop --> database
  desktop -->|"abstractions"| workspace
  web --> workbench
  web --> config
  web --> sdk
  web -->|"abstractions"| workspace
  mobile --> config
  mobile -->|"abstractions"| workspace
  storybook --> workbench
  storybook --> ui
  api --> apidomain
  api --> database
  api --> config
  docs -.->|"generated from"| domains

  workbench --> ui
  workbench -->|"abstractions"| editor
  workbench -->|"abstractions"| links
  workbench -->|"abstractions"| storage
  workbench -->|"abstractions"| workspace
  config ==>|"implementation"| editor
  config ==>|"implementation"| links
  config ==>|"implementation"| indexer
  config ==>|"implementation"| storage
  config ==>|"implementation"| workspace
  links -->|"abstractions"| editor
  database -->|"abstractions"| workspace
  storagedrivers -->|"abstractions"| storage
  desktop --> storagedrivers
  web --> storagedrivers

  editor --> ioc
  links --> ioc
  indexer --> ioc
  storage --> ioc
  workspace --> ioc
  apidomain --> ioc
  ioc --> common
  ui --> common
```

## Rules the picture encodes

- An arrow into a domain does not mean "knows how it works". Every one of them
  except `config`'s lands on the domain's stable surface, which holds no
  constructible service — so the container stays the only way an implementation
  is ever obtained, and that is checked rather than trusted (ADR 023).
- Domains never depend on an app, on the workbench or on a UI library — nor on
  an input library: the workbench turns a drag into a `Placement` and the
  workspace only ever sees that (ADR 016).
- A domain that outgrows its facade gains capability modules rather than more
  methods (ADR 015); see the
  [workspace components](c4-level-3-workspace-components.md).
- `link-viewer` depends on `editor` — an accepted, one-directional extension
  (ADR 003).
- `indexer` depends on neither, and neither depends on it. It indexes whatever
  its contributors are taught to extract; `config` teaches it Markdown (ADR 021); see
  the [indexing components](c4-level-3-indexing.md).
- `config` is the only unit allowed to know every domain: it composes them.
- `database` implements workspace contracts; the workspace knows nothing of SQL.
- `storage-drivers` is the mirror image: a package implementing a domain's
  contract, one driver per platform, so no app holds file-system code of its
  own (ADR 024). An app depends on it to mount one, never to call one.
