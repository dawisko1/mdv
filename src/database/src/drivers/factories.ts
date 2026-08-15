import { MemoryDriver } from './memory-driver'
import { PostgresConnection, type PgPool } from './postgres-connection'
import { SqlDriver } from './sql-driver'
import { SqliteConnection, type SqliteDriver } from './sqlite-connection'
import type { DriverBuilder, DriverRegistry, DriverSettings, PersistenceDriver } from './driver'

/**
 * Loads the PostgreSQL pool constructor.
 */
export type PgPoolLoader = () => Promise<new (config: unknown) => PgPool>

/**
 * Loads the native SQLite constructor.
 */
export type SqliteEngineLoader = () => Promise<SqliteDriver>

/**
 * Builds a PostgreSQL driver.
 *
 * The client library is loaded lazily and only when the configuration asks for
 * this engine, so a deployment on another one neither installs nor bundles it.
 *
 * @param load - Supplies the pool constructor, `pg` by default.
 * @returns A builder the registry can hold.
 */
export function postgresDriverFactory(load: PgPoolLoader = defaultPgPool): DriverBuilder {
  return async (settings: DriverSettings): Promise<PersistenceDriver> => {
    const Pool = await load()
    return new SqlDriver(
      new PostgresConnection(
        new Pool({
          host: settings.host,
          port: settings.port,
          database: settings.database,
          user: settings.user,
          password: settings.password,
        }),
      ),
      'postgres',
    )
  }
}

/**
 * Builds a SQLite driver.
 *
 * @param load - Supplies the native constructor, `better-sqlite3` by default.
 * A host that bundles the binding itself — Electron does — passes its own.
 * @returns A builder the registry can hold.
 */
export function sqliteDriverFactory(load: SqliteEngineLoader = defaultSqliteEngine): DriverBuilder {
  return async (settings: DriverSettings): Promise<PersistenceDriver> => {
    const Engine = await load()
    return new SqlDriver(new SqliteConnection(Engine, settings.file ?? 'database.sqlite'), 'sqlite')
  }
}

/**
 * Builds the in-memory driver.
 *
 * @returns A driver holding everything in memory.
 */
export const memoryDriverFactory: DriverBuilder = async (): Promise<PersistenceDriver> =>
  new MemoryDriver()

/**
 * The drivers this package ships.
 *
 * Every host — the server, the desktop, the command line, and a mobile shell
 * later — registers these rather than writing its own, which is what keeps a
 * driver a reusable piece of infrastructure instead of an app's private detail.
 *
 * @param overrides - Builders replacing or extending the standard set, for a
 * host that supplies its own engine binding.
 * @returns The registry to resolve a configured driver name against.
 */
export function standardDriverRegistry(
  overrides: Readonly<Record<string, DriverBuilder>> = {},
): DriverRegistry {
  return {
    postgres: postgresDriverFactory(),
    sqlite: sqliteDriverFactory(),
    memory: memoryDriverFactory,
    ...overrides,
  }
}

/** Loads `pg` on demand. */
async function defaultPgPool(): Promise<new (config: unknown) => PgPool> {
  const module = (await import('pg')) as unknown as { Pool: new (config: unknown) => PgPool }
  return module.Pool
}

/** Loads `better-sqlite3` on demand. */
async function defaultSqliteEngine(): Promise<SqliteDriver> {
  const module = (await import('better-sqlite3')) as unknown as { default: SqliteDriver }
  return module.default
}
