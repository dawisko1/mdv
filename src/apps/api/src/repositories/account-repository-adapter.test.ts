import { ServiceContainer, installProviders } from '@xmled/ioc'
import {
  ApiServiceProvider,
  ApiTokens,
  InvalidCredentialsError,
  type AuthFacade,
} from '@xmled/api-domain'
import {
  AccountRepository,
  MemoryDriver,
  Migrator,
  SqlDriver,
  migrations,
  type PersistenceDriver,
} from '@xmled/database'
import { NodeSqliteConnection } from '@xmled/testing'
import { standardDriverRegistry } from '@xmled/database'
import { HmacTokenIssuer, ScryptHasher } from '../container'
import { AccountRepositoryAdapter } from './account-repository-adapter'

const drivers: readonly [string, () => PersistenceDriver][] = [
  ['memory', () => new MemoryDriver()],
  ['sqlite', () => new SqlDriver(new NodeSqliteConnection(), 'sqlite')],
]

/**
 * Boots the exact composition the server uses, against a given engine.
 *
 * Nothing below `openStorage` names an engine, so swapping the driver here is
 * the same switch `DB_CLIENT` performs in production.
 */
async function bootedAuth(
  build: () => PersistenceDriver,
): Promise<{ auth: AuthFacade; close: () => Promise<void> }> {
  const driver = build()
  await new Migrator(driver, migrations).up()
  const container = new ServiceContainer()
  container.value(ApiTokens.Accounts, new AccountRepositoryAdapter(new AccountRepository(driver)))
  container.value(ApiTokens.Hasher, new ScryptHasher('pepper'))
  container.value(ApiTokens.Tokens, new HmacTokenIssuer('test-secret', 3600))
  await installProviders(container, [
    new ApiServiceProvider({ accessTtl: 3600, minPasswordLength: 12 }),
  ])
  return { auth: container.resolve(ApiTokens.Auth), close: () => driver.close() }
}

const credentials = {
  email: 'Author@Example.test',
  name: 'Author',
  password: 'correct horse battery staple',
}

describe.each(drivers)('the API composition on the %s engine', (_name, build) => {
  it('registers an account and signs it in again', async () => {
    const { auth, close } = await bootedAuth(build)

    const registered = await auth.register(credentials)
    expect(registered.account).toMatchObject({ email: 'author@example.test', role: 'owner' })

    const signedIn = await auth.signIn({
      email: credentials.email,
      password: credentials.password,
    })
    expect(signedIn.account.id).toBe(registered.account.id)
    await close()
  })

  it('really hashes the password before storing it', async () => {
    const { auth, close } = await bootedAuth(build)
    await auth.register(credentials)

    await expect(
      auth.signIn({ email: credentials.email, password: 'not the password' }),
    ).rejects.toThrow(InvalidCredentialsError)
    await close()
  })

  it('accepts its own tokens and rejects a forged one', async () => {
    const { auth, close } = await bootedAuth(build)
    const session = await auth.register(credentials)

    expect(await auth.accountFor(session.accessToken)).toMatchObject({
      email: 'author@example.test',
    })
    expect(await auth.accountFor('forged.signature')).toBeNull()
    await close()
  })

  it('refuses a second registration of the same address', async () => {
    const { auth, close } = await bootedAuth(build)
    await auth.register(credentials)

    await expect(auth.register(credentials)).rejects.toThrow()
    await close()
  })
})

describe('the drivers available to the server', () => {
  it('come from the database package rather than the app', () => {
    expect(Object.keys(standardDriverRegistry()).sort()).toEqual(['memory', 'postgres', 'sqlite'])
  })

  it('build an engine the configuration names', async () => {
    const registry = standardDriverRegistry()
    const driver = await (registry.memory as NonNullable<(typeof registry)['memory']>)({})

    expect(driver.name).toBe('memory')
    await driver.close()
  })
})
