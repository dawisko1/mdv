import { token } from '@xmled/ioc'
import type {
  AccountRepository,
  DocumentRepository,
  PasswordHasher,
  TokenIssuer,
} from './contracts'
import type { AuthFacade } from './facade/auth-facade'
import type { DocumentFacade } from './facade/document-facade'
import type { AuthService } from './services/auth-service'
import type { DocumentService } from './services/document-service'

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
  /** Facade consumed by the document controller. */
  Documents: token<DocumentFacade>('api.documents'),
  /** Rules governing the documents of a workspace. */
  DocumentService: token<DocumentService>('api.document-service'),
  /** Persistence of documents. */
  DocumentStore: token<DocumentRepository>('api.document-store'),
  /** Password hashing boundary. */
  Hasher: token<PasswordHasher>('api.hasher'),
  /** Token minting boundary. */
  Tokens: token<TokenIssuer>('api.tokens'),
} as const
