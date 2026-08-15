# Database

Persistence for the whole product: the driver abstraction, the drivers, the
schema builder, the migration runner and the repositories.

## The layering

```
model → application → repository → records → driver → engine
```

Read it as: a service works with domain models; a repository maps those onto
**records** and asks a **driver** for them; the driver is the only thing that
knows an engine exists (ADR 017).

Two rules keep it honest, and both are checked:

- **No SQL above a driver.** Statements exist only in `src/drivers/sql-driver.ts`
  and `src/schema/`.
- **No engine client above a composition root.** `pg` and `better-sqlite3` are
  imported only by `src/cli.ts`, the API's `persistence.ts` and the desktop's
  `main/database.ts` — and always dynamically, so an unused engine is neither
  loaded nor bundled.

## Drivers

| Driver         | Engine                  | Used by                          |
| -------------- | ----------------------- | -------------------------------- |
| `SqlDriver`    | PostgreSQL or SQLite    | the server, the desktop, the CLI |
| `MemoryDriver` | none — records in a map | tests, demos, CI smoke runs      |

The factories live here, not in the applications: a driver is infrastructure
several hosts share. An app calls `standardDriverRegistry()` and overrides only
what its host demands — Electron supplies its own SQLite binding because the
native module is external to that bundle.

A host registers what it can supply and configuration names one:

```bash
DB_CLIENT=postgres npm run db:migrate
```

```bash
DB_CLIENT=memory npm run db:migrate
```

## Adding a driver

1. Implement `PersistenceDriver` and its `Collection`.
2. Add it to the conformance suite list in
   `src/drivers/driver-conformance.test.ts`. If it passes, it is interchangeable
   with the others — that suite is the contract.
3. Register a builder in the composition roots that can supply it.

Nothing else changes. No repository, migration or service is touched.

## Migrations

Timestamped classes in `migrations/`, applied by `Migrator` through
`driver.schema`. See ADR 009; the runner is engine-agnostic since ADR 017, so
the same migrations apply on SQLite, PostgreSQL and in memory.
