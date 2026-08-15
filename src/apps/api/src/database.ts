import { Pool } from 'pg'
import {
  Migrator,
  PostgresConnection,
  SqlAccountRepository,
  migrations,
  type DatabaseConnection,
  type PgPool,
} from '@xmled/database'
import { serverDatabaseConfig } from '@xmled/app-config'
import type { AccountRepository } from '@xmled/api-domain'
import { SqlAccountRepositoryAdapter } from './repositories/sql-account-repository-adapter'

const RETRY_DELAY_MS = 1000

/**
 * Everything the server keeps for persistence.
 */
export interface ServerStorage {
  /** Open connection, closed when the process stops. */
  readonly connection: DatabaseConnection
  /** Account repository bound behind the domain contract. */
  readonly accounts: AccountRepository
}

/**
 * Opens the server database and brings its schema up to date.
 *
 * In a container stack the API usually starts before PostgreSQL is accepting
 * connections, so the first connection is retried rather than fatal.
 *
 * @param attempts - How many times to wait for the server before giving up.
 * @returns The connection and the repositories built on it.
 */
export async function openStorage(attempts = 30): Promise<ServerStorage> {
  const pool = new Pool({
    host: serverDatabaseConfig.host,
    port: serverDatabaseConfig.port,
    database: serverDatabaseConfig.database,
    user: serverDatabaseConfig.user,
    password: serverDatabaseConfig.password,
  }) as unknown as PgPool

  const connection = new PostgresConnection(pool)
  await waitForServer(connection, attempts)
  await new Migrator(connection, migrations).up()

  return {
    connection,
    accounts: new SqlAccountRepositoryAdapter(new SqlAccountRepository(connection)),
  }
}

/**
 * Polls the database until it answers.
 *
 * @param connection - Connection under test.
 * @param attempts - How many times to try before giving up.
 * @throws Error when the server never answered.
 */
async function waitForServer(connection: DatabaseConnection, attempts: number): Promise<void> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await connection.query('SELECT 1')
      return
    } catch (failure) {
      if (attempt === attempts) {
        throw new Error(
          `The database did not answer after ${attempts} attempts: ${
            failure instanceof Error ? failure.message : String(failure)
          }`,
        )
      }
      await delay(RETRY_DELAY_MS)
    }
  }
}

/** Waits for a number of milliseconds. */
function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}
