import type { Request } from 'express'
import { ApiTokens, type Account } from '@xmled/api-domain'
import { container } from '../container'

/**
 * Resolves the account behind a bearer token.
 *
 * TSOA calls this for every route decorated with `@Security('bearer')`; the
 * resolved account is attached to the request and handed to the controller.
 *
 * @param request - Incoming request.
 * @param securityName - Name of the security scheme TSOA matched.
 * @returns The authenticated account.
 * @throws Error when the token is missing or does not identify an account.
 */
export async function expressAuthentication(
  request: Request,
  securityName: string,
): Promise<Account> {
  if (securityName !== 'bearer') {
    throw new Error(`Unsupported security scheme: ${securityName}`)
  }
  const header = request.headers.authorization ?? ''
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : ''
  const account = token ? await container().resolve(ApiTokens.Auth).accountFor(token) : null
  if (!account) {
    throw new Error('Unauthenticated')
  }
  return account
}
