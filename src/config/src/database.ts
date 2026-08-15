import { defineConfig } from './define-config'
import { env, envNumber } from './env'

/**
 * Connection settings of the server database.
 *
 * @deprecated Prefer `serverPersistenceConfig`, which also names the driver
 * (ADR 017). Kept because the compose file and the documentation still speak
 * of these variables.
 */
export interface ServerDatabaseConfig {
  /** Host name of the server. */
  readonly host: string
  /** Port of the server. */
  readonly port: number
  /** Database name. */
  readonly database: string
  /** Login user. */
  readonly user: string
  /** Password, read from the environment and never stored in config. */
  readonly password: string
}

/**
 * Server database settings, read on access.
 */
export const serverDatabaseConfig: ServerDatabaseConfig = defineConfig<ServerDatabaseConfig>({
  host: () => env('DB_HOST', '127.0.0.1'),
  port: () => envNumber('DB_PORT', 5432),
  database: () => env('DB_NAME', 'xmled'),
  user: () => env('DB_USER', 'xmled'),
  password: () => env('DB_PASSWORD'),
})
