# ADR 017 [Accepted] - A Driver Layer Beneath the Repositories

Status: Accepted
Since: 2026-08-15

---

## Proposal

Put a **persistence driver** between the repositories and the storage engine,
so the chain reads

```
model → application → repository → records → driver → engine
```

Repositories express intent against a driver; drivers translate that to an
engine. Nothing above a driver names an engine or writes a statement.

## Purpose

ADR 013 claimed the database boundary fitted any engine. It did not. Two things
were wrong:

- The API's composition constructed a PostgreSQL pool directly, so the server
  was welded to one engine.
- Worse, `DatabaseConnection` spoke **SQL**. Every repository wrote statements,
  which made the repositories SQL-shaped. A repository whose contract is "run
  this SQL" is not hiding persistence — it is forwarding it, and the pattern's
  whole purpose is lost.

## Solves

- The engine becomes configuration. `DB_CLIENT=sqlite` runs the same server on
  SQLite, `memory` runs it on nothing at all — no code change.
- Repositories are written once and verified against every engine, because they
  contain no dialect.
- A future engine that is not SQL needs one new driver, not a second repository
  layer.
- Tests run the real repositories on a real engine without a database server.

## Considered & Rejected

- **Keeping SQL in the repositories, injecting only the connection** — the
  status quo, and the thing being fixed: the coupling was to the _language_,
  not merely to the client library.
- **An ORM or query builder (Prisma, TypeORM, Knex)** — rejected again for the
  reasons in ADR 009, and each would put its own dialect above the repositories,
  which is the same mistake with a nicer syntax.
- **A full query language in the driver** (joins, expressions, aggregates) —
  rejected: every driver would have to implement all of it, and the abstraction
  would leak toward whichever engine was written first. The vocabulary is
  deliberately small.
- **A repository interface per engine** — rejected: it multiplies the code that
  must stay in step, which is what the driver removes.

## Choice

```ts
interface PersistenceDriver {
  readonly name: string
  readonly schema: SchemaOperations
  collection<T>(name: string): Collection<T>
  transaction<T>(work: () => Promise<T>): Promise<T>
  close(): Promise<void>
}

interface Collection<T> {
  find(criteria?: Criteria<T>): Promise<T[]>
  findOne(criteria?: Criteria<T>): Promise<T | null>
  insert(record: Partial<T>): Promise<void>
  upsert(record: Partial<T>, conflictOn: readonly (keyof T & string)[]): Promise<void>
  update(where: Partial<T>, changes: Partial<T>): Promise<void>
  remove(where: Partial<T>): Promise<void>
  count(where?: Partial<T>): Promise<number>
}
```

`Criteria` covers equality matching, ordering and a limit. Two drivers ship:
`SqlDriver` (over the SQLite and PostgreSQL connections) and `MemoryDriver`.

Selection is a registry the composition root fills, resolved by name from
configuration:

```ts
const apiDrivers: DriverRegistry = {
  postgres: async (s) => new SqlDriver(new PostgresConnection(new Pool(s))),
  sqlite: async (s) => new SqlDriver(new SqliteConnection(Database, s.file)),
  memory: async () => new MemoryDriver(),
}
```

Each engine's client library is imported dynamically, so a SQLite deployment
never loads the PostgreSQL client and neither is bundled where it is unused.

## How

- The migration runner works on a driver: the ledger is a collection and the
  DDL goes through `driver.schema`, so migrations run on any engine — the
  memory driver simply treats schema operations as no-ops.
- The API health probe counts a collection rather than issuing `SELECT 1`.
- One **conformance suite** runs against every driver. The repositories and the
  migration suites are parameterised the same way, so "works on both engines"
  is asserted, not asserted-by-comment.

## Impact

- The driver vocabulary is small on purpose. A repository that needs a join or
  an aggregate is a signal to extend `Criteria` for every driver, not to reach
  past the driver — and if a query genuinely needs one engine's power, that is
  a new decision, recorded as its own ADR.
- `MemoryDriver` assigns identifiers by insertion order; a repository must not
  assume identifiers survive a restart on it.
- The SQL connections remain exported, because a composition root must build
  one to construct a `SqlDriver`. They are ingredients, not an application-level
  abstraction.
- The driver **factories** live in `@xmled/database`
  (`standardDriverRegistry()`), not in the applications. A first version put
  them in the API, which made a reusable piece of infrastructure into one app's
  private detail and would have forced the desktop, the CLI and a mobile shell
  to each write their own. An app now registers the standard set and overrides
  only where its host demands it — Electron supplies its own SQLite binding,
  because the native module is external to that bundle.
- ADR 009 and ADR 013 are amended: migrations act on `SchemaOperations` through
  a driver, and the container stack picks its engine by configuration.

## Metadata

| Date       | Author    | Revision | Related                   |
| ---------- | --------- | -------- | ------------------------- |
| 2026-08-15 | Core team | 1        | ADR 003, ADR 009, ADR 013 |
