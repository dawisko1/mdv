/**
 * Value objects of the API domain.
 *
 * @packageDocumentation
 */

/**
 * An account, as every consumer outside the domain sees it.
 */
export interface Account {
  /** Stable identifier. */
  readonly id: number
  /** Login address, lower-cased. */
  readonly email: string
  /** Display name. */
  readonly name: string
  /** Role governing what the account may do. */
  readonly role: AccountRole
}

/**
 * What an account is allowed to do.
 */
export type AccountRole = 'owner' | 'editor' | 'reader'

/**
 * Credentials presented at sign-in.
 */
export interface Credentials {
  /** Login address. */
  readonly email: string
  /** Plain password, never stored and never logged. */
  readonly password: string
}

/**
 * Result of a successful sign-in.
 */
export interface AuthenticatedSession {
  /** Account the tokens belong to. */
  readonly account: Account
  /** Short-lived token sent with every request. */
  readonly accessToken: string
  /** Long-lived token used to mint a new access token. */
  readonly refreshToken: string
  /** Lifetime of the access token, in seconds. */
  readonly expiresIn: number
}

/**
 * Raised when credentials do not identify an account.
 */
export class InvalidCredentialsError extends Error {
  /**
   * Creates the error.
   */
  public constructor() {
    super('The email address or the password is incorrect')
    this.name = 'InvalidCredentialsError'
  }
}

/**
 * Raised when a registration is refused.
 */
export class RegistrationError extends Error {
  /**
   * Creates the error.
   *
   * @param message - Reason the registration was refused.
   */
  public constructor(message: string) {
    super(message)
    this.name = 'RegistrationError'
  }
}
