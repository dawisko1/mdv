import { resolve } from 'node:path'
import { migrations } from '../migrations'
import { seeders } from '../seeds'
import type { DatabaseConnection } from './contracts'
import { Migrator } from './migrations/migrator'
import { SqliteConnection, type SqliteDriver } from './drivers/sqlite-connection'
import { PostgresConnection, type PgPool } from './drivers/postgres-connection'

/**
 * Command line entry point of the database package.
 *
 * Usage: `npm run db:migrate`, `npm run db:rollback`, `npm run db:seed`.
 * `DB_CLIENT` selects the target: `sqlite` (default) or `postgres`.
 *
 * @returns A promise resolved once the command finished.
 */
async function main(): Promise<void> {
  const command = process.argv[2] ?? 'status'
  const connection = await openConnection()
  const migrator = new Migrator(connection, migrations)

  try {
    await run(command, migrator, connection)
  } finally {
    await connection.close()
  }
}

/**
 * Opens the connection named by the environment.
 *
 * The drivers are imported here, in the only entry point guaranteed to
 * run on a server, so neither native SQLite nor `pg` is pulled into a bundle.
 *
 * @returns The open connection.
 */
async function openConnection(): Promise<DatabaseConnection> {
  if (process.env.DB_CLIENT === 'postgres') {
    const { Pool } = (await import('pg')) as unknown as { Pool: new (config: unknown) => PgPool }
    return new PostgresConnection(
      new Pool({
        host: process.env.DB_HOST ?? '127.0.0.1',
        port: Number(process.env.DB_PORT ?? 5432),
        database: process.env.DB_NAME ?? 'xmled',
        user: process.env.DB_USER ?? 'xmled',
        password: process.env.DB_PASSWORD ?? '',
      }),
    )
  }
  const { default: Database } = (await import('better-sqlite3')) as unknown as {
    default: SqliteDriver
  }
  return new SqliteConnection(
    Database,
    resolve(process.env.DESKTOP_DB_FILE ?? 'src/database/database.sqlite'),
  )
}

/** Runs one command and prints its outcome. */
async function run(
  command: string,
  migrator: Migrator,
  connection: DatabaseConnection,
): Promise<void> {
  switch (command) {
    case 'migrate':
      print('Applied', await migrator.up())
      return
    case 'rollback':
      print('Reverted', await migrator.down())
      return
    case 'seed':
      for (const seeder of seeders) {
        await seeder.run(connection)
      }
      print(
        'Seeded',
        seeders.map((seeder) => seeder.name),
      )
      return
    default:
      for (const entry of await migrator.status()) {
        process.stdout.write(`${entry.applied ? '[x]' : '[ ]'} ${entry.name}\n`)
      }
  }
}

/** Prints a list of names under a heading. */
function print(label: string, names: readonly string[]): void {
  process.stdout.write(names.length === 0 ? `Nothing to do.\n` : `${label}:\n`)
  for (const name of names) {
    process.stdout.write(`  ${name}\n`)
  }
}

void main().catch((failure: unknown) => {
  process.stderr.write(`${failure instanceof Error ? failure.message : String(failure)}\n`)
  process.exitCode = 1
})
