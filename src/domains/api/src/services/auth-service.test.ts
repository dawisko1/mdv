import { ServiceContainer, installProviders } from '@xmled/ioc'
import type { AccountRepository, PasswordHasher, TokenClaims, TokenIssuer } from '../contracts'
import {
  InvalidCredentialsError,
  RegistrationError,
  type Account,
  type AccountRole,
} from '../model'
import { ApiServiceProvider } from '../provider'
import { ApiTokens } from '../tokens'
import type { AuthFacade } from '@xmled/api-domain'

class MemoryAccounts implements AccountRepository {
  private readonly rows: (Account & { passwordHash: string })[] = []

  public async findByEmail(email: string): Promise<(Account & { passwordHash: string }) | null> {
    return this.rows.find((row) => row.email === email.toLowerCase()) ?? null
  }

  public async findById(id: number): Promise<Account | null> {
    return this.rows.find((row) => row.id === id) ?? null
  }

  public async create(input: {
    email: string
    name: string
    passwordHash: string
    role: AccountRole
  }): Promise<Account> {
    const row = { id: this.rows.length + 1, ...input }
    this.rows.push(row)
    return { id: row.id, email: row.email, name: row.name, role: row.role }
  }
}

const reversingHasher: PasswordHasher = {
  hash: async (password) => `hashed:${password}`,
  verify: async (password, hash) => hash === `hashed:${password}`,
}

const plainTokens: TokenIssuer = {
  issueAccess: (claims) => `access:${claims.subject}:${claims.role}`,
  issueRefresh: (claims) => `refresh:${claims.subject}:${claims.role}`,
  verify: (token): TokenClaims | null => {
    const [, subject, role] = token.split(':')
    return subject ? { subject: Number(subject), role: (role ?? 'editor') as AccountRole } : null
  },
}

async function bootedAuth(): Promise<AuthFacade> {
  const container = new ServiceContainer()
  container.value(ApiTokens.Accounts, new MemoryAccounts())
  container.value(ApiTokens.Hasher, reversingHasher)
  container.value(ApiTokens.Tokens, plainTokens)
  await installProviders(container, [
    new ApiServiceProvider({ accessTtl: 3600, minPasswordLength: 12 }),
  ])
  return container.resolve(ApiTokens.Auth)
}

describe('AuthService through its facade', () => {
  const valid = { email: 'Author@Example.test', name: 'Author', password: 'correct horse battery' }

  it('registers an account and returns a session', async () => {
    const auth = await bootedAuth()
    const session = await auth.register(valid)

    expect(session.account).toMatchObject({ email: 'author@example.test', role: 'owner' })
    expect(session.accessToken).toBe('access:1:owner')
    expect(session.expiresIn).toBe(3600)
  })

  it('refuses a short password', async () => {
    const auth = await bootedAuth()

    await expect(auth.register({ ...valid, password: 'short' })).rejects.toThrow(RegistrationError)
  })

  it('refuses a duplicate address', async () => {
    const auth = await bootedAuth()
    await auth.register(valid)

    await expect(auth.register(valid)).rejects.toThrow(RegistrationError)
  })

  it('signs a registered account in, ignoring the address case', async () => {
    const auth = await bootedAuth()
    await auth.register(valid)

    const session = await auth.signIn({ email: 'AUTHOR@example.test', password: valid.password })

    expect(session.account.name).toBe('Author')
  })

  it('never returns the stored hash', async () => {
    const auth = await bootedAuth()
    await auth.register(valid)

    const session = await auth.signIn({ email: valid.email, password: valid.password })

    expect(Object.keys(session.account)).toEqual(['id', 'email', 'name', 'role'])
  })

  it('rejects a wrong password and an unknown address alike', async () => {
    const auth = await bootedAuth()
    await auth.register(valid)

    await expect(auth.signIn({ email: valid.email, password: 'wrong password!' })).rejects.toThrow(
      InvalidCredentialsError,
    )
    await expect(
      auth.signIn({ email: 'nobody@example.test', password: 'whatever it is' }),
    ).rejects.toThrow(InvalidCredentialsError)
  })

  it('exchanges a refresh token for a new session', async () => {
    const auth = await bootedAuth()
    const registered = await auth.register(valid)

    const refreshed = await auth.refresh(registered.refreshToken)

    expect(refreshed.account.id).toBe(registered.account.id)
  })

  it('identifies the account behind an access token', async () => {
    const auth = await bootedAuth()
    const registered = await auth.register(valid)

    expect(await auth.accountFor(registered.accessToken)).toMatchObject({ id: 1 })
    expect(await auth.accountFor('access:99:owner')).toBeNull()
  })
})
