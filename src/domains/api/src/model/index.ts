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
 * A stored document, as every consumer outside the domain sees it.
 */
export interface Document {
  /** Identifier, unique within one account's workspace. */
  readonly id: string
  /** Path inside the workspace, relative to its root. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** Markdown source. */
  readonly content: string
}

/**
 * Fields accepted when storing a document.
 */
export interface DocumentDraft {
  /** Path inside the workspace, relative to its root. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** Markdown source. */
  readonly content: string
}

/**
 * Raised when a document is asked for and the account does not have one.
 *
 * Separate from a general failure because the boundary owes the client a 404
 * here: "there is no such document of yours" is an answer, not a breakage.
 */
export class DocumentNotFoundError extends Error {
  /**
   * Creates the error.
   *
   * @param id - Identifier that matched nothing.
   */
  public constructor(public readonly id: string) {
    super(`No document “${id}” exists in this workspace`)
    this.name = 'DocumentNotFoundError'
  }
}

/**
 * Raised when a document is refused before it reaches storage.
 */
export class InvalidDocumentError extends Error {
  /**
   * Creates the error.
   *
   * @param message - Why the document was refused.
   */
  public constructor(message: string) {
    super(message)
    this.name = 'InvalidDocumentError'
  }
}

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
 * Raised when a request carries no usable identity.
 *
 * Distinct from {@link InvalidCredentialsError}, which answers "these
 * credentials are wrong"; this one answers "you have not presented any". Both
 * are refusals the boundary must report as 401 rather than losing them in a
 * generic failure.
 */
export class UnauthenticatedError extends Error {
  /**
   * Creates the error.
   *
   * @param reason - Why the identity was rejected, for the log rather than the
   * client.
   */
  public constructor(public readonly reason: string = 'No valid credentials were presented') {
    super('Authentication is required')
    this.name = 'UnauthenticatedError'
  }
}

/**
 * Raised when an authenticated account may not do what it asked.
 */
export class ForbiddenError extends Error {
  /**
   * Creates the error.
   *
   * @param message - What was refused.
   */
  public constructor(message = 'That action is not allowed for this account') {
    super(message)
    this.name = 'ForbiddenError'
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
