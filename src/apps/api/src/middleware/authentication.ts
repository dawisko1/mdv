import type { Request } from 'express'
import { ApiTokens, UnauthenticatedError, type Account } from '@xmled/api-domain'
import { container } from '../container'

/**
 * Resolves the account behind a bearer token.
 *
 * TSOA calls this for every route decorated with `@Security('bearer')`. It
 * throws {@link UnauthenticatedError} rather than a bare `Error`, because the
 * boundary maps that to 401 — a plain error would arrive at the client as an
 * internal failure and hide the real reason.
 *
 * @param request - Incoming request.
 * @param securityName - Name of the security scheme TSOA matched.
 * @returns The authenticated account.
 * @throws UnauthenticatedError when no valid identity was presented.
 */
export async function expressAuthentication(
  request: Request,
  securityName: string,
): Promise<Account> {
  if (securityName !== 'bearer') {
    throw new UnauthenticatedError(`Unsupported security scheme: ${securityName}`)
  }
  const header = request.header('authorization') ?? ''
  if (!header.startsWith('Bearer ')) {
    throw new UnauthenticatedError('The Authorization header is missing or malformed')
  }
  const account = await container()
    .resolve(ApiTokens.Auth)
    .accountFor(header.slice('Bearer '.length))
  if (!account) {
    throw new UnauthenticatedError('The access token is invalid or has expired')
  }
  return account
}
