import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { ApiServiceProvider, ApiTokens } from '@xmled/api-domain'
import type {
  AccountRepository,
  DocumentRepository,
  PasswordHasher,
  TokenClaims,
  TokenIssuer,
} from '@xmled/api-domain'
import { authConfig } from '@xmled/app-config'
import { ServiceContainer, installProviders } from '@xmled/ioc'

const derive = promisify(scrypt)

let instance: ServiceContainer | null = null

/**
 * Reads the container of the running server.
 *
 * @returns The booted container.
 * @throws Error when called before {@link bootContainer}.
 */
export function container(): ServiceContainer {
  if (!instance) {
    throw new Error('The API container has not been booted yet')
  }
  return instance
}

/**
 * Builds the container of the server.
 *
 * @param accounts - Repository the accounts are read from and written to.
 * @param documents - Repository the documents are read from and written to.
 * @returns The booted container.
 */
export async function bootContainer(
  accounts: AccountRepository,
  documents: DocumentRepository,
): Promise<ServiceContainer> {
  const built = new ServiceContainer()
  built.value(ApiTokens.Accounts, accounts)
  built.value(ApiTokens.DocumentStore, documents)
  built.value(ApiTokens.Hasher, new ScryptHasher(authConfig.pepper))
  built.value(ApiTokens.Tokens, new HmacTokenIssuer(authConfig.jwtSecret, authConfig.accessTtl))
  await installProviders(built, [
    new ApiServiceProvider({
      accessTtl: authConfig.accessTtl,
      minPasswordLength: authConfig.minPasswordLength,
    }),
  ])
  instance = built
  return built
}

/**
 * Password hashing with scrypt from the Node standard library.
 */
export class ScryptHasher implements PasswordHasher {
  /**
   * Creates the hasher.
   *
   * @param pepper - Extra value mixed into every hash, read from the secrets.
   */
  public constructor(private readonly pepper: string) {}

  /** {@inheritDoc @xmled/api-domain#PasswordHasher.hash} */
  public async hash(password: string): Promise<string> {
    const salt = randomBytes(16).toString('hex')
    const derived = (await derive(`${password}${this.pepper}`, salt, 64)) as Buffer
    return `${salt}:${derived.toString('hex')}`
  }

  /** {@inheritDoc @xmled/api-domain#PasswordHasher.verify} */
  public async verify(password: string, hash: string): Promise<boolean> {
    const [salt, stored] = hash.split(':')
    if (!salt || !stored) {
      return false
    }
    const derived = (await derive(`${password}${this.pepper}`, salt, 64)) as Buffer
    const expected = Buffer.from(stored, 'hex')
    return expected.length === derived.length && timingSafeEqual(expected, derived)
  }
}

/**
 * Signed token issuer.
 *
 * The payload is base64url encoded and signed with an HMAC over the configured
 * secret — enough for the first online release, and replaceable by a library
 * without touching the domain, which only knows {@link TokenIssuer}.
 */
export class HmacTokenIssuer implements TokenIssuer {
  /**
   * Creates the issuer.
   *
   * @param secret - Signing secret read from the environment.
   * @param accessTtl - Lifetime of an access token, in seconds.
   */
  public constructor(
    private readonly secret: string,
    private readonly accessTtl: number,
  ) {}

  /** {@inheritDoc @xmled/api-domain#TokenIssuer.issueAccess} */
  public issueAccess(claims: TokenClaims): string {
    return this.sign(claims, this.accessTtl)
  }

  /** {@inheritDoc @xmled/api-domain#TokenIssuer.issueRefresh} */
  public issueRefresh(claims: TokenClaims): string {
    return this.sign(claims, this.accessTtl * 24)
  }

  /** {@inheritDoc @xmled/api-domain#TokenIssuer.verify} */
  public verify(token: string): TokenClaims | null {
    const [payload, signature] = token.split('.')
    if (!payload || !signature || this.signature(payload) !== signature) {
      return null
    }
    const decoded = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8'),
    ) as TokenClaims & {
      exp: number
    }
    return decoded.exp * 1000 > Date.now() ? { subject: decoded.subject, role: decoded.role } : null
  }

  /** Encodes and signs one payload. */
  private sign(claims: TokenClaims, ttlSeconds: number): string {
    const payload = Buffer.from(
      JSON.stringify({ ...claims, exp: Math.floor(Date.now() / 1000) + ttlSeconds }),
    ).toString('base64url')
    return `${payload}.${this.signature(payload)}`
  }

  /** Computes the signature of an encoded payload. */
  private signature(payload: string): string {
    return createHash('sha256').update(`${payload}${this.secret}`).digest('base64url')
  }
}
