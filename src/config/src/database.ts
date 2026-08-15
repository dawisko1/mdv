import { env, envNumber } from './env'

/**
 * Connection settings of the server database.
 */
export interface ServerDatabaseConfig {
  /** Driver the server talks to. */
  readonly client: 'postgres'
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
 * Connection settings of the desktop database.
 */
export interface DesktopDatabaseConfig {
  /** Driver the desktop talks to. */
  readonly client: 'sqlite'
  /** File name, resolved against the user data directory. */
  readonly file: string
}

/**
 * Server database settings.
 */
export const serverDatabaseConfig: ServerDatabaseConfig = {
  client: 'postgres',
  host: env('DB_HOST', '127.0.0.1'),
  port: envNumber('DB_PORT', 5432),
  database: env('DB_NAME', 'xmled'),
  user: env('DB_USER', 'xmled'),
  password: env('DB_PASSWORD'),
}

/**
 * Desktop database settings.
 */
export const desktopDatabaseConfig: DesktopDatabaseConfig = {
  client: 'sqlite',
  file: env('DESKTOP_DB_FILE', 'database.sqlite'),
}
