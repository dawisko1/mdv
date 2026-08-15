import type { AccountRepository, PasswordHasher, TokenIssuer } from '../contracts'
import {
  InvalidCredentialsError,
  RegistrationError,
  type Account,
  type AuthenticatedSession,
  type Credentials,
} from '../model'

/**
 * Rules of registering and signing in.
 */
export class AuthService {
  /**
   * Creates the service.
   *
   * @param accounts - Persistence of accounts.
   * @param hasher - Password hashing boundary.
   * @param tokens - Token minting boundary.
   * @param accessTtl - Lifetime of an access token, in seconds.
   * @param minPasswordLength - Shortest password the product accepts.
   */
  public constructor(
    private readonly accounts: AccountRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenIssuer,
    private readonly accessTtl: number,
    private readonly minPasswordLength: number,
  ) {}

  /**
   * Registers an account and signs it in.
   *
   * @param input - Address, display name, and password.
   * @returns The session of the new account.
   * @throws RegistrationError when the address is taken or the password weak.
   */
  public async register(
    input: Credentials & { readonly name: string },
  ): Promise<AuthenticatedSession> {
    if (input.password.length < this.minPasswordLength) {
      throw new RegistrationError(
        `The password must be at least ${this.minPasswordLength} characters long`,
      )
    }
    if (await this.accounts.findByEmail(input.email)) {
      throw new RegistrationError('That email address is already registered')
    }
    const account = await this.accounts.create({
      email: input.email.toLowerCase(),
      name: input.name,
      passwordHash: await this.hasher.hash(input.password),
      role: 'owner',
    })
    return this.sessionFor(account)
  }

  /**
   * Signs an account in.
   *
   * @param credentials - Address and password presented by the user.
   * @returns The session of the account.
   * @throws InvalidCredentialsError when the pair does not match an account.
   */
  public async signIn(credentials: Credentials): Promise<AuthenticatedSession> {
    const stored = await this.accounts.findByEmail(credentials.email)
    if (!stored || !(await this.hasher.verify(credentials.password, stored.passwordHash))) {
      throw new InvalidCredentialsError()
    }
    const { passwordHash: _passwordHash, ...account } = stored
    return this.sessionFor(account)
  }

  /**
   * Exchanges a refresh token for a fresh session.
   *
   * @param refreshToken - Token presented by the client.
   * @returns The new session.
   * @throws InvalidCredentialsError when the token is invalid or expired.
   */
  public async refresh(refreshToken: string): Promise<AuthenticatedSession> {
    const claims = this.tokens.verify(refreshToken)
    const account = claims ? await this.accounts.findById(claims.subject) : null
    if (!account) {
      throw new InvalidCredentialsError()
    }
    return this.sessionFor(account)
  }

  /**
   * Identifies the account behind an access token.
   *
   * @param accessToken - Token presented by the client.
   * @returns The account, or `null` when the token does not identify one.
   */
  public async accountFor(accessToken: string): Promise<Account | null> {
    const claims = this.tokens.verify(accessToken)
    return claims ? this.accounts.findById(claims.subject) : null
  }

  /** Mints the token pair of an account. */
  private sessionFor(account: Account): AuthenticatedSession {
    const claims = { subject: account.id, role: account.role }
    return {
      account,
      accessToken: this.tokens.issueAccess(claims),
      refreshToken: this.tokens.issueRefresh(claims),
      expiresIn: this.accessTtl,
    }
  }
}
