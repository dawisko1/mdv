# Storybook

Workshop for the **higher level** components — the workbench, the file
explorer, the graph. Base primitives from `@xmled/ui` are deliberately not
catalogued here: they are covered by their unit tests, and a story per button
is noise.

Stories run against real domains with in-memory boundaries
(`stories/support/story-host.tsx`), so what you see is the shipped behaviour,
not a mock of it.

```bash
npm run storybook
```

Equivalent to `npm run dev --workspace=@xmled/storybook`; it serves on
<http://localhost:6006>.
