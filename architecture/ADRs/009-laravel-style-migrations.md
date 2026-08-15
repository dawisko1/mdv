# ADR 009 [Accepted] - Laravel-style Migrations

Status: Accepted
Since: 2026-08-14

---

## Proposal

Write schema changes as timestamped, reversible migration classes with `up` and
`down`, applied by a first-party runner against a narrow connection interface.

## Purpose

Two databases have to stay in step — SQLite on the desktop and PostgreSQL on the
server — and an installed desktop application must be able to upgrade its own
schema without a database administrator.

## Solves

- A schema change is a reviewable file, not a manual statement.
- Migrations are ordered, recorded and batched, so `rollback` reverts exactly
  the last group.
- The same migration produces valid SQL for both dialects.
- The desktop migrates itself at start-up; migrations are idempotent.

## Considered & Rejected

- **Prisma** — rejected: it owns the schema, the client and the query layer,
  which would push an ORM through the repository boundary of ADR 003.
- **TypeORM** — rejected: decorator-driven entities would leak persistence
  concerns into the domain models.
- **Knex** — the closest fit and a reasonable future swap, but it adds a query
  builder the product does not use; the repositories write their own SQL.
- **Raw `.sql` files per dialect** — rejected: every change would be written
  twice and could silently diverge.

## Choice

`src/database/migrations/<timestamp>_<name>.ts`, each exporting a class
implementing `Migration`. `SchemaBuilder` and `Blueprint` render the dialect;
`Migrator` records applied names and batches in a `migrations` table.

## How

```ts
export class CreateSessionsTable implements Migration {
  public readonly name = '2026_01_01_000003_create_sessions_table'

  public async up(schema: SchemaOperations): Promise<void> {
    await schema.create('sessions', (table) => {
      table.id()
      table.string('workspace_root').unique()
      table.json('snapshot')
      table.timestamp('saved_at')
    })
  }

  public async down(schema: SchemaOperations): Promise<void> {
    await schema.drop('sessions')
  }
}
```

The operations are asynchronous because the same migration has to run against
a network database; see ADR 013. Since
[ADR 017](017-persistence-driver-layer.md) the runner acts on a persistence
driver rather than a SQL connection, so the ledger is a collection and a
migration runs on any engine the host registers.

## Impact

- The builder covers create, drop, indexes and foreign keys. Anything else uses
  `schema.raw`, which is dialect-specific by definition.
- Migrations are listed in `migrations/index.ts` because bundlers cannot glob a
  directory at runtime; forgetting the entry is the one easy mistake.
- Column alteration is not supported: the SQLite way is create, copy, swap, and
  a migration that needs it writes those steps explicitly.

## Metadata

| Date       | Author    | Revision | Related          |
| ---------- | --------- | -------- | ---------------- |
| 2026-08-14 | Core team | 1        | ADR 007, ADR 012 |
