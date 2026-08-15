import { token } from '@xmled/ioc'
import type { AccountRepository, PasswordHasher, TokenIssuer } from './contracts'
import type { AuthFacade } from './facade/auth-facade'
import type { AuthService } from './services/auth-service'

/**
 * Abstractions the API domain publishes to the container.
 */
export const ApiTokens = {
  /** Facade consumed by the controllers. */
  Auth: token<AuthFacade>('api.auth'),
  /** Rules of registration and sign-in. */
  AuthService: token<AuthService>('api.auth-service'),
  /** Persistence of accounts. */
  Accounts: token<AccountRepository>('api.accounts'),
  /** Password hashing boundary. */
  Hasher: token<PasswordHasher>('api.hasher'),
  /** Token minting boundary. */
  Tokens: token<TokenIssuer>('api.tokens'),
} as const
