# ADR 008 [Accepted] - CSS Modules with Radix Primitives

Status: Accepted
Since: 2026-08-14

---

## Proposal

Style the product with CSS modules over a set of design tokens, and take
unstyled behaviour (dialog, scroll area, tooltip) from Radix Primitives.

## Purpose

The stack requires CSS modules and a UI library that is not Tailwind. Accessible
overlays are hard to write correctly, and worth taking from a library; visual
identity is not.

## Solves

- Locally scoped class names, no cascade accidents between packages.
- Focus traps, escape handling, ARIA wiring and portalling come from Radix.
- Theming is one place: redefine the custom properties on the root element.
- Storybook renders the same CSS the application ships.

## Considered & Rejected

- **Tailwind** — excluded by the requirements, and utility classes in JSX fight
  the "components hold only markup and hooks" rule.
- **MUI or Chakra** — rejected: both bring an opinionated visual language and a
  runtime styling engine that duplicates what CSS modules already do.
- **styled-components / Emotion** — rejected: runtime cost and a second styling
  paradigm next to the required CSS modules.
- **Radix Themes** (rather than Primitives) — rejected: it ships styling, which
  is the part this project keeps.

## Choice

`@radix-ui/react-*` primitives for behaviour, one `*.module.css` next to each
component for appearance, and `src/packages/ui/src/styles/tokens.css` for the
palette, spacing, radii and fonts.

## How

- Components read custom properties only — never a literal colour.
- Light and dark are two token sets, selected by `data-theme` on the workbench
  root, with a `prefers-color-scheme` fallback for `system`.
- The CodeMirror theme is written against the same tokens, so the editor and
  the chrome cannot drift apart.

## Impact

- Every host must import `@xmled/ui/styles.css` once.
- CSS modules need bundler support; Jest maps them through
  `identity-obj-proxy`, so tests assert behaviour rather than class names.
- Radix pulls a handful of small packages into the renderer bundle.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 005, ADR 010 |
