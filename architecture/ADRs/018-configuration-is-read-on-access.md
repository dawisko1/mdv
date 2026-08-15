# ADR 018 [Accepted] - Configuration Is Read on Access, and `.env` Cascades

Status: Accepted
Since: 2026-08-15

---

## Proposal

Configuration objects resolve each field when it is read, not when their module
is imported. A Node entry point loads `.env` files through
`@xmled/app-config/environment`, which cascades from the working directory
upwards and never overwrites a variable the real environment already set.

## Purpose

`.env` was not respected at all. Three faults stacked up:

- **Nothing loaded it.** No entry point called dotenv, so a file could only
  ever be read by accident.
- **Configuration was computed at import time.** `export const config = {…}`
  runs the moment anything imports the module, so even after adding a loader
  the values would depend on whether the loader happened to run before the
  first import — a bug that returns the next time an import is reordered.
- **`env.ts` captured `process.env` itself** in a module-level constant, so
  anything written to the environment afterwards was invisible.

The server also read `process.env.API_HOST` directly, bypassing the config
layer, which is why `API_HOST` in a file changed nothing.

## Solves

- A `.env` at the repository root or beside an app is honoured by the API, the
  desktop shell and the database CLI.
- Import order stops mattering: a value is read when it is used.
- Docker Compose and CI keep winning over files, because the real environment
  is never overwritten.
- Tests can set a variable between cases and see the effect.

## Considered & Rejected

- **`import 'dotenv/config'` as the first import of each entry point** —
  rejected: it works only while nobody reorders imports and nothing imports the
  config transitively first. It is the fragile version of this fix.
- **`node --env-file=.env`** — rejected as the only mechanism: it covers the
  server but not Electron's main process, and it does not cascade.
- **Reading `process.env` at the point of use everywhere** — rejected: that is
  what the config layer exists to prevent, and it spreads variable names
  through the codebase.
- **Freezing configuration after an explicit `initialise()`** — rejected as
  ceremony; reading on access achieves the same with no start-up ordering.

## Choice

`defineConfig` builds a frozen object whose properties are getters:

```ts
export const apiConfig: ApiConfig = defineConfig<ApiConfig>({
  host: () => env('API_HOST', '0.0.0.0'),
  port: () => envNumber('API_PORT', 4000),
})
```

`loadEnvironment()` walks from the working directory to the filesystem root,
reading `.env.local` then `.env` in each directory, applying nearest-first and
skipping any name already present in `process.env`.

It lives at the subpath `@xmled/app-config/environment` rather than in the
package barrel, because it imports `node:fs`: a browser bundle that pulled it
in would break exactly as ADR 014 describes.

## How

```ts
// an entry point, before anything reads configuration
loadEnvironment()
```

Called by the API's `start()`, the desktop's `whenReady`, and the database CLI.
Because configuration resolves on access, this ordering is a convenience rather
than a requirement.

## Impact

- Every read costs a property lookup and an environment read. Configuration is
  read at start-up and on request boundaries, so this does not matter; a hot
  path that needed a value in a loop should hoist it into a local.
- `process.env` remains the transport, so a variable is still a string and
  still global. The config layer is what gives it a name, a type and a default.
- A host with no `.env` behaves exactly as before, on defaults.
- The `.env.example` file is the contract for what may be set; anything else is
  invisible to the config layer by design.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-15 | Core team | 1        | ADR 014, ADR 017 |
