import { defineConfig } from './define-config'
import { env, envNumber } from './env'

/**
 * Which persistence engine the application runs on, and how to reach it.
 *
 * The driver is a string, not a union of the engines that happen to exist
 * today: a host registers the drivers it can supply and this only has to name
 * one of them (ADR 017).
 */
export interface PersistenceConfig {
  /** Driver to use, matched against the host's registry. */
  readonly driver: string
  /** Host name, for a networked engine. */
  readonly host: string
  /** Port, for a networked engine. */
  readonly port: number
  /** Database or namespace name. */
  readonly database: string
  /** Login user. */
  readonly user: string
  /** Password, read from the environment and never stored in config. */
  readonly password: string
  /** File name, for an embedded engine. */
  readonly file: string
}

/**
 * Persistence settings of the server, read on access.
 */
export const serverPersistenceConfig: PersistenceConfig = defineConfig<PersistenceConfig>({
  driver: () => env('DB_CLIENT', 'postgres'),
  host: () => env('DB_HOST', '127.0.0.1'),
  port: () => envNumber('DB_PORT', 5432),
  database: () => env('DB_NAME', 'xmled'),
  user: () => env('DB_USER', 'xmled'),
  password: () => env('DB_PASSWORD'),
  file: () => env('DB_FILE', 'xmled.sqlite'),
})

/**
 * Persistence settings of the desktop application, read on access.
 */
export const desktopPersistenceConfig: PersistenceConfig = defineConfig<PersistenceConfig>({
  driver: () => env('DESKTOP_DB_CLIENT', 'sqlite'),
  host: () => '',
  port: () => 0,
  database: () => '',
  user: () => '',
  password: () => '',
  file: () => env('DESKTOP_DB_FILE', 'database.sqlite'),
})
