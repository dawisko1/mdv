import { defineConfig } from './define-config'
import { env, envNumber } from './env'

/**
 * Settings of the HTTP server.
 */
export interface ApiConfig {
  /** Interface the server binds to. */
  readonly host: string
  /** Port the server listens on. */
  readonly port: number
  /** Largest request body accepted. */
  readonly bodyLimit: string
}

/**
 * Server settings, read from the environment on access.
 *
 * The server reads these rather than `process.env` directly: configuration is
 * the config layer's job, and going through it is what makes `.env` and a
 * container's variables behave the same way.
 */
export const apiConfig: ApiConfig = defineConfig<ApiConfig>({
  host: () => env('API_HOST', '0.0.0.0'),
  port: () => envNumber('API_PORT', 4000),
  bodyLimit: () => env('API_BODY_LIMIT', '4mb'),
})
