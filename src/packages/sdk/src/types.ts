/**
 * Account as returned by the API.
 */
export interface AccountDto {
  /** Stable identifier. */
  readonly id: number
  /** Login address. */
  readonly email: string
  /** Display name. */
  readonly name: string
  /** Role governing what the account may do. */
  readonly role: string
}

/**
 * Session returned by the authentication endpoints.
 */
export interface SessionDto {
  /** Account the tokens belong to. */
  readonly account: AccountDto
  /** Short-lived token sent with every request. */
  readonly accessToken: string
  /** Long-lived token used to mint a new access token. */
  readonly refreshToken: string
  /** Lifetime of the access token, in seconds. */
  readonly expiresIn: number
}

/**
 * Document as returned by the API.
 */
export interface DocumentDto {
  /** Workspace-unique identifier. */
  readonly id: string
  /** Path inside the workspace. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** Markdown source. */
  readonly content: string
}

/**
 * Body of a document write.
 */
export interface DocumentInput {
  /** Path inside the workspace. */
  readonly path: string
  /** Display title. */
  readonly title: string
  /** Markdown source. */
  readonly content: string
}

/**
 * Error payload the API returns for a failed request.
 */
export interface ApiErrorBody {
  /** Human-readable description. */
  readonly message: string
  /** Machine-readable identifier. */
  readonly code?: string
  /** Trace the server recorded the failure under. */
  readonly traceId?: string
}
