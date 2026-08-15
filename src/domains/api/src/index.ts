/**
 * API domain.
 *
 * Accounts, credentials, and sessions of the online product. It knows nothing
 * about HTTP: the controllers of `src/apps/api` translate requests into calls
 * on {@link AuthFacade}.
 *
 * @packageDocumentation
 */
export * from './model'
export * from './contracts'
export * from './tokens'
export * from './facade/auth-facade'
export * from './provider'
export { AuthService } from './services/auth-service'
