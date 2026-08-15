import { defineConfig } from './define-config'
import { env, envNumber } from './env'

/**
 * Settings of the authentication system used from phase two on.
 */
export interface AuthConfig {
  /** Signing secret of the access tokens. */
  readonly jwtSecret: string
  /** Lifetime of an access token, in seconds. */
  readonly accessTtl: number
  /** Lifetime of a refresh token, in seconds. */
  readonly refreshTtl: number
  /** Extra value mixed into every password hash. */
  readonly pepper: string
  /** Minimum length accepted for a new password. */
  readonly minPasswordLength: number
}

/**
 * Authentication settings, read on access. Secrets come from the environment
 * only, and are never written into this file.
 */
export const authConfig: AuthConfig = defineConfig<AuthConfig>({
  jwtSecret: () => env('AUTH_JWT_SECRET'),
  accessTtl: () => envNumber('AUTH_JWT_TTL', 3600),
  refreshTtl: () => envNumber('AUTH_REFRESH_TTL', 1_209_600),
  pepper: () => env('AUTH_PASSWORD_PEPPER'),
  minPasswordLength: () => 12,
})
