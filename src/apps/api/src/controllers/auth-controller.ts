import { Body, Controller, Post, Route, SuccessResponse, Tags } from 'tsoa'
import { ApiTokens, type AuthenticatedSession } from '@xmled/api-domain'
import { container } from '../container'

/**
 * Body of a registration request.
 */
export interface RegisterBody {
  /** Login address. */
  readonly email: string
  /** Display name. */
  readonly name: string
  /** Plain password, at least the configured minimum length. */
  readonly password: string
}

/**
 * Body of a sign-in request.
 */
export interface LoginBody {
  /** Login address. */
  readonly email: string
  /** Plain password. */
  readonly password: string
}

/**
 * Body of a token refresh request.
 */
export interface RefreshBody {
  /** Refresh token issued at sign-in. */
  readonly refreshToken: string
}

/**
 * Registration and sign-in.
 *
 * Controllers hold no rules: each method translates a request into one call on
 * the domain facade resolved from the container.
 */
@Route('auth')
@Tags('Authentication')
export class AuthController extends Controller {
  /**
   * Registers an account and signs it in.
   *
   * @param body - Address, display name, and password.
   * @returns The session of the new account.
   */
  @Post('register')
  @SuccessResponse(201, 'Created')
  public async register(@Body() body: RegisterBody): Promise<AuthenticatedSession> {
    this.setStatus(201)
    return container().resolve(ApiTokens.Auth).register(body)
  }

  /**
   * Signs an account in.
   *
   * @param body - Address and password.
   * @returns The session of the account.
   */
  @Post('login')
  public async login(@Body() body: LoginBody): Promise<AuthenticatedSession> {
    return container().resolve(ApiTokens.Auth).signIn(body)
  }

  /**
   * Exchanges a refresh token for a fresh session.
   *
   * @param body - Refresh token issued at sign-in.
   * @returns The new session.
   */
  @Post('refresh')
  public async refresh(@Body() body: RefreshBody): Promise<AuthenticatedSession> {
    return container().resolve(ApiTokens.Auth).refresh(body.refreshToken)
  }
}
