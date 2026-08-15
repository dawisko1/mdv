import { resolve } from 'node:path'
import { migrations } from '../migrations'
import { seeders } from '../seeds'
import { loadEnvironment } from '@xmled/app-config/environment'
import { standardDriverRegistry } from './drivers/factories'
import { openDriver, type PersistenceDriver } from './drivers/driver'
import { Migrator } from './migrations/migrator'

/**
 * Command line entry point of the database package.
 *
 * Usage: `npm run db:migrate`, `npm run db:rollback`, `npm run db:seed`.
 * `DB_CLIENT` selects the engine: `postgres`, `sqlite` or `memory`.
 *
 * @returns A promise resolved once the command finished.
 */
async function main(): Promise<void> {
  loadEnvironment()
  const command = process.argv[2] ?? 'status'
  const driver = await openDriver(standardDriverRegistry(), process.env.DB_CLIENT ?? 'sqlite', {
    host: process.env.DB_HOST ?? '127.0.0.1',
    port: Number(process.env.DB_PORT ?? 5432),
    database: process.env.DB_NAME ?? 'xmled',
    user: process.env.DB_USER ?? 'xmled',
    password: process.env.DB_PASSWORD ?? '',
    file: resolve(process.env.DB_FILE ?? 'src/database/database.sqlite'),
  })
  const migrator = new Migrator(driver, migrations)

  try {
    await run(command, migrator, driver)
  } finally {
    await driver.close()
  }
}

/** Runs one command and prints its outcome. */
async function run(command: string, migrator: Migrator, driver: PersistenceDriver): Promise<void> {
  switch (command) {
    case 'migrate':
      print('Applied', await migrator.up())
      return
    case 'rollback':
      print('Reverted', await migrator.down())
      return
    case 'seed':
      for (const seeder of seeders) {
        await seeder.run(driver)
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
