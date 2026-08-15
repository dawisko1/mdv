import { env } from './env'

/**
 * Settings of the application itself.
 */
export interface AppConfig {
  /** Product name shown in window titles and menus. */
  readonly name: string
  /** Deployment environment. */
  readonly environment: 'local' | 'staging' | 'production'
  /** True when developer affordances are enabled. */
  readonly debug: boolean
  /** Folder name created under the user data directory. */
  readonly dataDirectory: string
}

/**
 * Application settings, read once at start-up.
 */
export const appConfig: AppConfig = {
  name: 'XMLED',
  environment: (env('APP_ENV', 'local') as AppConfig['environment']) ?? 'local',
  debug: env('NODE_ENV', 'development') !== 'production',
  dataDirectory: 'xmled',
}
