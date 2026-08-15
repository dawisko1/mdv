# Storybook

Workshop for the **higher level** components — the workbench, the file
explorer, the graph. Base primitives from `@xmled/ui` are deliberately not
catalogued here: they are covered by their unit tests, and a story per button
is noise.

Stories boot the **real** application container — the one
`createApplicationContainer` builds for the desktop — over the in-memory
boundaries from `@xmled/fakes`. Only the edges are substituted: a map instead
of a disk, an object instead of SQLite. Everything above them is the shipped
code, so what you see is the real behaviour rather than a mock of it.

Storybook runs in a browser, so it must never import `@xmled/testing`: that
entry point reaches doubles that need Node (a real SQLite engine), and a
browser bundle cannot resolve them. See
[ADR 014](../../../architecture/ADRs/014-fakes-as-a-package.md).

```bash
npm run storybook
```

Equivalent to `npm run dev --workspace=@xmled/storybook`; it serves on
<http://localhost:6006>.
