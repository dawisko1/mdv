import { join } from 'node:path'
import Database from 'better-sqlite3'
import {
  Migrator,
  StoredPreferencesRepository,
  StoredSessionRepository,
  migrations,
  openDriver,
  sqliteDriverFactory,
  standardDriverRegistry,
  type PersistenceDriver,
  type SqliteDriver as SqliteEngine,
} from '@mdv/database'
import { desktopPersistenceConfig } from '@mdv/app-config'
import type { PreferencesRepository, SessionRepository } from '@mdv/workspace/abstractions'

/**
 * Drivers the desktop application can supply.
 *
 * The drivers themselves come from `@mdv/database`; the shell only overrides
 * how the SQLite binding is obtained, because electron-vite marks the native
 * module external and the packaged app must use the copy it ships rather than
 * resolving one at runtime.
 */
const desktopDrivers = standardDriverRegistry({
  sqlite: sqliteDriverFactory(async () => Database as unknown as SqliteEngine),
})

/**
 * Everything the main process keeps for local persistence.
 */
export interface DesktopStorage {
  /** Open driver, closed when the application quits. */
  readonly driver: PersistenceDriver
  /** Settings repository backed by the driver. */
  readonly preferences: PreferencesRepository
  /** Return point repository backed by the driver. */
  readonly sessions: SessionRepository
}

/**
 * Opens local persistence and brings its schema up to date.
 *
 * Migrations run on every start: they are idempotent, and doing it here means
 * an upgraded application never meets an outdated schema.
 *
 * @param userDataDirectory - Directory Electron reserves for this application.
 * @returns The driver and the repositories built on it.
 */
export async function openStorage(userDataDirectory: string): Promise<DesktopStorage> {
  const driver = await openDriver(desktopDrivers, desktopPersistenceConfig.driver, {
    ...desktopPersistenceConfig,
    file: join(userDataDirectory, desktopPersistenceConfig.file),
  })
  await new Migrator(driver, migrations).up()
  return {
    driver,
    preferences: new StoredPreferencesRepository(driver),
    sessions: new StoredSessionRepository(driver),
  }
}
