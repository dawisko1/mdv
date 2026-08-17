import type { Account, AccountRole, Document, DocumentDraft } from '../model'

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
 * Persistence boundary for documents.
 *
 * Every method is scoped by the owning account rather than trusting the
 * identifier alone: an identifier is client-supplied, so a repository that
 * looked one up on its own would hand one account another's document.
 *
 * Nothing here names an engine. The host binds an implementation over whatever
 * driver it configured, which is what lets the same rules serve an in-memory
 * store in tests and a SQL engine in production (ADR 017).
 */
export interface DocumentRepository {
  /**
   * Lists every document of one account.
   *
   * @param accountId - Owner whose documents to list.
   * @returns The documents, in a stable order.
   */
  listFor(accountId: number): Promise<readonly Document[]>

  /**
   * Finds one document of one account.
   *
   * @param accountId - Owner the document must belong to.
   * @param id - Identifier of the document.
   * @returns The document, or `null` when the account has no such document.
   */
  findFor(accountId: number, id: string): Promise<Document | null>

  /**
   * Stores a document, replacing any the account already had under that id.
   *
   * @param accountId - Owner the document belongs to.
   * @param id - Identifier of the document.
   * @param draft - Path, title and content to store.
   * @returns The stored document.
   */
  save(accountId: number, id: string, draft: DocumentDraft): Promise<Document>

  /**
   * Removes one document of one account.
   *
   * @param accountId - Owner the document must belong to.
   * @param id - Identifier of the document.
   * @returns True when a document was removed.
   */
  removeFor(accountId: number, id: string): Promise<boolean>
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
