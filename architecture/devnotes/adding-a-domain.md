# Adding a domain

The checklist, using `link-viewer` as the worked example.

1. **Create the package** under `src/domains/<name>` with a `package.json`
   pointing `main`/`types` at `src/index.ts`, and a `tsconfig.json` extending
   `packages/config/tsconfig/base.json`.

2. **Add the path** to `tsconfig.base.json` under `compilerOptions.paths`. That
   single entry teaches TypeScript, Jest and every bundler how to resolve it.

3. **Write the model first** — plain value objects in `src/model`, no behaviour
   beyond invariants.

4. **Declare the contracts** in `src/contracts`: what the domain needs from the
   outside (ports) and what it offers (services). Nothing here imports a
   concrete class.

5. **Implement services** in `src/services`, one process per class, each method
   at a single level of abstraction and composed of named steps.

6. **Implement repositories** for the persistence contracts. Anything durable
   goes behind one.

7. **Write the facade** in `src/facade`. It is the only thing a consumer sees.

8. **Publish tokens** in `src/tokens.ts`, one per abstraction.

8b. **Publish the stable surface** in `src/abstractions.ts` — model, contracts,
tokens, and the facade as a `type` — and add
`"./abstractions": "./src/abstractions.ts"` to the package `exports`. This is
what every consumer outside `src/config` imports, and ESLint fails the build if
one reaches for the full entry point instead (ADR 023).

9. **Write the provider** in `src/provider.ts`. It is the only file allowed to
   name the concrete classes of the domain. Use `boot()` for anything that must
   happen after every other provider registered — that is where `link-viewer`
   adds its diagnostic provider to the editor's registry.

10. **Register it** in `src/config/container.ts`, in an order where an override
    (like `editor.reference-index`) comes after the binding it replaces.

11. **Test it** next to the code, building a real container with in-memory
    bindings from `@mdv/testing`.

12. **Record the decision** if the domain introduces one: a new ADR, numbered,
    kebab-case, following `000-adr-template.md`.

Steps 1, 2, 8b and 10 have companions that are easy to forget: add **both**
paths (the package and its `/abstractions`) to `tsconfig.base.json` and to the
alias maps in `apps/web/vite.config.ts`,
`apps/desktop/electron.vite.config.ts` and `apps/storybook/.storybook/main.ts`
— subpath first, since Vite matches in declaration order — add the domain to the
restricted-import list in `eslint.config.mjs`, and run `npm install` so npm
links the new workspace.

## Extending another domain without coupling to it

Three mechanisms:

- **Implement its port.** `LinkReferenceIndex` implements the editor's
  `ReferenceIndexPort`; the provider binds it over the editor's null default, so
  reference completion starts working and the editor never learns why.
- **Register into its registry.** `LinkDiagnosticProvider` is added to
  `editor.diagnostic-providers` in `boot()`, so broken links appear as
  underlines alongside Markdown and language findings.
- **Let the configuration layer introduce them.** When neither domain should
  depend on the other — the editor and the index (ADR 021) — each declares the
  interface it needs, `config` writes the two adapters, and a provider in
  `config` registers them. Prefer this whenever a dependency arrow between the
  two domains would look arbitrary in the container diagram.
