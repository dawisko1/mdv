import { join } from 'node:path'
import Database from 'better-sqlite3'
import {
  Migrator,
  SqliteConnection,
  SqlitePreferencesRepository,
  SqliteSessionRepository,
  migrations,
  type DatabaseConnection,
  type SqliteDriver,
} from '@xmled/database'
import type { PreferencesRepository, SessionRepository } from '@xmled/workspace'

/**
 * Everything the main process keeps for local persistence.
 */
export interface DesktopStorage {
  /** Open connection, closed when the application quits. */
  readonly connection: DatabaseConnection
  /** Settings repository backed by the connection. */
  readonly preferences: PreferencesRepository
  /** Return point repository backed by the connection. */
  readonly sessions: SessionRepository
}

/**
 * Opens the local database and brings its schema up to date.
 *
 * Migrations run on every start: they are idempotent, and doing it here means
 * an upgraded application never meets an outdated schema.
 *
 * @param userDataDirectory - Directory Electron reserves for this application.
 * @param fileName - Name of the database file inside that directory.
 * @returns The connection and the repositories built on it.
 */
export async function openStorage(
  userDataDirectory: string,
  fileName: string,
): Promise<DesktopStorage> {
  const connection = new SqliteConnection(
    Database as unknown as SqliteDriver,
    join(userDataDirectory, fileName),
  )
  await new Migrator(connection, migrations).up()
  return {
    connection,
    preferences: new SqlitePreferencesRepository(connection),
    sessions: new SqliteSessionRepository(connection),
  }
}
