# ADR 013 [Accepted] - Containerised Deployment of the Online Stack

Status: Accepted
Since: 2026-08-15

---

## Proposal

Ship the online product as three containers — PostgreSQL, the API and the web
workbench behind nginx — described by one `docker-compose.yml` at the root, and
make the API bundle itself into a single file so its runtime image carries no
`node_modules`.

## Purpose

The API could not run at all: it needed a PostgreSQL nobody had, its schema was
never applied, and `DatabaseConnection` was synchronous, which no network
driver can implement. Deployment also has to be reproducible in CI and on a
cloud host, not only on a developer machine.

## Solves

- One command brings up the whole online stack, schema included.
- The database boundary now fits both SQLite and PostgreSQL, so the migrations
  written for the desktop apply unchanged on the server.
- The API waits for the database instead of crash-looping on a cold start.
- Health checks make `depends_on: condition: service_healthy` meaningful, which
  is what CI and orchestrators use to sequence a stack.
- The browser talks to one origin: nginx proxies `/api`, so no CORS exception
  is needed in production.

## Considered & Rejected

- **Keeping the synchronous connection and a separate async Postgres path** —
  rejected: two database abstractions means two migration runners and two
  repository styles.
- **An ORM (Prisma, TypeORM) for the server only** — rejected for the reasons
  in ADR 009, and it would have split desktop and server persistence in two.
- **Running the API from `tsc` output** — rejected: workspace packages are
  consumed as TypeScript source (ADR 001) and `tsc` does not rewrite import
  specifiers, so the emitted JavaScript cannot resolve `@xmled/*` at runtime.
- **Shipping `node_modules` in the runtime image** — rejected: a bundle is
  smaller, starts faster and cannot drift from what was built.
- **Kubernetes manifests now** — rejected as premature. Compose describes the
  same topology and converts when there is somewhere to deploy it.

## Choice

`DatabaseConnection` becomes asynchronous (`Promise` everywhere, including
`transaction`). `PostgresConnection` wraps a `pg` pool and rewrites the `?`
placeholders the repositories are written with into `$n`; `SqliteConnection`
keeps its synchronous driver behind the same asynchronous interface and issues
`BEGIN`/`COMMIT` itself, because `better-sqlite3` cannot wrap awaited work.

The API is bundled by esbuild into `dist/builds/api/<version>/server.js` and
copied into a `node:22-alpine` image on its own.

## How

```
docker compose up --build

postgres   postgres:16-alpine, named volume, pg_isready health check
   ↑ service_healthy
api        node:22-alpine + one bundled file
           waits for the database, runs the migrations, then listens
   ↑ service_healthy (/health probes the database, not just the process)
web        nginx:1.27-alpine, static bundle, proxies /api → api:4000
```

Secrets are read from `.env` with `${DB_PASSWORD:?…}` markers, so the stack
refuses to start rather than fall back to a default password.

## Impact

- Every migration and repository is now `async`; the desktop opens its storage
  with `await`. The `Migration` interface changed shape, which is a breaking
  change for any migration written against the old one.
- `pg` is a dependency of the database package, imported dynamically in the CLI
  and directly by the API, so neither the renderer nor the desktop bundle pulls
  it in.
- The API image contains no desktop or web code, and the web image contains no
  server code, as ADR 011 requires.
- The stack is described but not yet exercised on this machine: Docker is not
  installed here, so the compose file and both Dockerfiles have been validated
  by parsing and review only. The first `docker compose up` on a machine with
  Docker is the real proof.

**Amended by [ADR 017](017-persistence-driver-layer.md).** This decision left
the API constructing a PostgreSQL pool directly, and left `DatabaseConnection`
speaking SQL — so the portability claimed above was not real. The engine is now
chosen by configuration from a driver registry, and `DB_CLIENT` in the compose
file selects it.

## Metadata

| Date       | Author    | Revision | Related                   |
| ---------- | --------- | -------- | ------------------------- |
| 2026-08-15 | Core team | 1        | ADR 009, ADR 011, ADR 012 |
