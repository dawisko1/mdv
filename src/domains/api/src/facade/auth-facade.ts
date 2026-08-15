import type { Account, AuthenticatedSession, Credentials } from '../model'
import type { AuthService } from '../services/auth-service'

/**
 * Single entry point of the API domain.
 *
 * Controllers depend on this facade; everything behind it is resolved from the
 * container, so the HTTP layer can be replaced without touching a rule.
 */
export class AuthFacade {
  /**
   * Creates the facade.
   *
   * @param auth - Service holding the rules.
   */
  public constructor(private readonly auth: AuthService) {}

  /**
   * Registers an account and signs it in.
   *
   * @param input - Address, display name, and password.
   * @returns The session of the new account.
   */
  public register(input: Credentials & { readonly name: string }): Promise<AuthenticatedSession> {
    return this.auth.register(input)
  }

  /**
   * Signs an account in.
   *
   * @param credentials - Address and password presented by the user.
   * @returns The session of the account.
   */
  public signIn(credentials: Credentials): Promise<AuthenticatedSession> {
    return this.auth.signIn(credentials)
  }

  /**
   * Exchanges a refresh token for a fresh session.
   *
   * @param refreshToken - Token presented by the client.
   * @returns The new session.
   */
  public refresh(refreshToken: string): Promise<AuthenticatedSession> {
    return this.auth.refresh(refreshToken)
  }

  /**
   * Identifies the account behind an access token.
   *
   * @param accessToken - Token presented by the client.
   * @returns The account, or `null` when the token does not identify one.
   */
  public accountFor(accessToken: string): Promise<Account | null> {
    return this.auth.accountFor(accessToken)
  }
}
