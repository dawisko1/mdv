import type { Account, AccountRole } from '../model'

/**
 * An account together with its stored credential.
 */
export interface AccountWithSecret extends Account {
  /** Hash of the password never leaves the domain. */
  readonly passwordHash: string
}

/**
 * Persistence boundary for accounts.
 */
export interface AccountRepository {
  /**
   * Finds an account by its login address.
   *
   * @param email - Address to look up, in any case.
   * @returns The account with its credential, or `null` when unknown.
   */
  findByEmail(email: string): Promise<AccountWithSecret | null>

  /**
   * Finds an account by identifier.
   *
   * @param id - Identifier to look up.
   * @returns The account, or `null` when unknown.
   */
  findById(id: number): Promise<Account | null>

  /**
   * Stores a new account.
   *
   * @param input - Account fields, password already hashed.
   * @returns The stored account.
   */
  create(input: {
    readonly email: string
    readonly name: string
    readonly passwordHash: string
    readonly role: AccountRole
  }): Promise<Account>
}

/**
 * Password hashing boundary.
 *
 * Kept abstract so the algorithm can be replaced — and so the domain tests
 * never pay the cost of a real key derivation function.
 */
export interface PasswordHasher {
  /**
   * Hashes a plain password.
   *
   * @param password - Password to hash.
   * @returns The hash to store.
   */
  hash(password: string): Promise<string>

  /**
   * Checks a password against a stored hash.
   *
   * @param password - Password presented by the user.
   * @param hash - Hash read from storage.
   * @returns True when they match.
   */
  verify(password: string, hash: string): Promise<boolean>
}

/**
 * Claims carried by an access token.
 */
export interface TokenClaims {
  /** Identifier of the account. */
  readonly subject: number
  /** Role of the account. */
  readonly role: AccountRole
}

/**
 * Token minting and verification boundary.
 */
export interface TokenIssuer {
  /**
   * Mints an access token.
   *
   * @param claims - Claims to embed.
   * @returns The signed token.
   */
  issueAccess(claims: TokenClaims): string

  /**
   * Mints a refresh token.
   *
   * @param claims - Claims to embed.
   * @returns The signed token.
   */
  issueRefresh(claims: TokenClaims): string

  /**
   * Verifies a token.
   *
   * @param token - Token presented by the client.
   * @returns The claims, or `null` when the token is invalid or expired.
   */
  verify(token: string): TokenClaims | null
}
