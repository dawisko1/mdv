# C4 Level 2 — Containers

The deployable and shared units of the monorepo, and how they depend on each
other. Arrows point from the dependant to the dependency.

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
  end

  subgraph domains["src/domains — business logic"]
    editor["editor<br/><i>scan, parse, format, complete, lint</i>"]
    links["link-viewer<br/><i>references, graph, backlinks</i>"]
    workspace["workspace<br/><i>tabs, panels, commands, session</i><br/><i>+ mounted modules: placement, sync</i>"]
    apidomain["api domain<br/><i>accounts and authentication</i>"]
  end

  config["config<br/><i>settings + container composition</i>"]
  database["database<br/><i>schema builder, migrations, SQL repositories</i>"]

  desktop --> workbench
  desktop --> config
  desktop --> database
  web --> workbench
  web --> config
  web --> sdk
  mobile --> config
  storybook --> workbench
  storybook --> ui
  api --> apidomain
  api --> database
  api --> config
  docs -.->|"generated from"| domains

  workbench --> ui
  workbench --> editor
  workbench --> links
  workbench --> workspace
  config --> editor
  config --> links
  config --> workspace
  links --> editor
  database --> workspace

  editor --> ioc
  links --> ioc
  workspace --> ioc
  apidomain --> ioc
  ioc --> common
  ui --> common
```

## Rules the picture encodes

- Domains never depend on an app, on the workbench or on a UI library — nor on
  an input library: the workbench turns a drag into a `Placement` and the
  workspace only ever sees that (ADR 016).
- A domain that outgrows its facade gains capability modules rather than more
  methods (ADR 015); see the
  [workspace components](c4-level-3-workspace-components.md).
- `link-viewer` depends on `editor` — an accepted, one-directional extension
  (ADR 003).
- `config` is the only unit allowed to know every domain: it composes them.
- `database` implements workspace contracts; the workspace knows nothing of SQL.
