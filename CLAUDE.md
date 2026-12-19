# Project instructions

MDV — an Obsidian-like Markdown editor, forked from XMLED. Read `README.md`
first, then the ADRs in
`architecture/ADRs`.

## Non-negotiables

- **No `any`.** Prefer `unknown` and narrow immediately.
- **TSDoc on every exported symbol**, with `@param` and `@returns`.
- **Concrete classes never name other concrete classes.** Depend on a token or
  an interface; wire implementations in a `*ServiceProvider` or in
  `src/config/container.ts`.
- **Domains never import a host.** No Electron, no `window`, no Node built-ins
  inside `src/domains` or `src/packages/workbench`.
- **One level of abstraction per function.** Compose named steps.
- **Tests live next to the code** as `*.test.ts(x)`. `tests/` holds only shared
  stubs and fixtures.

## Where things go

| Kind of code                         | Location                                 |
| ------------------------------------ | ---------------------------------------- |
| Business rule                        | `src/domains/<domain>/src/services`      |
| Value object                         | `src/domains/<domain>/src/model`         |
| Interface (needed or offered)        | `src/domains/<domain>/src/contracts`     |
| Storage                              | `src/domains/<domain>/src/repositories`  |
| Public entry point of a domain       | `src/domains/<domain>/src/facade`        |
| Wiring                               | `provider.ts`, `src/config/container.ts` |
| Reusable helper, no business meaning | `src/packages/common`                    |
| Component with product knowledge     | `src/packages/workbench`                 |
| Component without it                 | `src/packages/ui`                        |

## Before finishing a change

```bash
npm test
```

```bash
npm run typecheck
```

```bash
npm run lint
```

An architectural decision needs an ADR: copy
`architecture/ADRs/000-adr-template.md`, keep the numbering and the kebab-case
name.
