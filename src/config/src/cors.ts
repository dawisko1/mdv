import { envList } from './env'

/**
 * Cross-origin settings of the API.
 */
export interface CorsConfig {
  /** Origins allowed calling the API. */
  readonly origins: readonly string[]
  /** Methods allowed on those origins. */
  readonly methods: readonly string[]
  /** True when browsers may send credentials. */
  readonly credentials: boolean
  /** Headers a client may send. */
  readonly allowedHeaders: readonly string[]
}

/**
 * Cross-origin settings, read from the environment.
 */
export const corsConfig: CorsConfig = {
  origins: envList('API_CORS_ORIGINS', ['http://localhost:5173']),
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  credentials: true,
  allowedHeaders: ['Content-Type', 'Authorization'],
}
