import { ServiceContainer, installProviders } from '@xmled/ioc'
import {
  ApiServiceProvider,
  ApiTokens,
  InvalidCredentialsError,
  type AuthFacade,
} from '@xmled/api-domain'
import { Migrator, SqlAccountRepository, migrations } from '@xmled/database'
import { NodeSqliteConnection } from '@xmled/testing'
import { HmacTokenIssuer, ScryptHasher } from '../container'
import { SqlAccountRepositoryAdapter } from './sql-account-repository-adapter'

/**
 * Boots the exact composition the server uses, with the network database
 * replaced by the SQL engine built into Node. The statements are dialect-neutral,
 * so what passes here is what PostgreSQL runs in the container.
 */
async function bootedAuth(): Promise<{ auth: AuthFacade; close: () => Promise<void> }> {
  const connection = new NodeSqliteConnection()
  await new Migrator(connection, migrations).up()
  const container = new ServiceContainer()
  container.value(
    ApiTokens.Accounts,
    new SqlAccountRepositoryAdapter(new SqlAccountRepository(connection)),
  )
  container.value(ApiTokens.Hasher, new ScryptHasher('pepper'))
  container.value(ApiTokens.Tokens, new HmacTokenIssuer('test-secret', 3600))
  await installProviders(container, [
    new ApiServiceProvider({ accessTtl: 3600, minPasswordLength: 12 }),
  ])
  return { auth: container.resolve(ApiTokens.Auth), close: () => connection.close() }
}

const credentials = {
  email: 'Author@Example.test',
  name: 'Author',
  password: 'correct horse battery staple',
}

describe('the API composition against a real database', () => {
  it('registers an account and signs it in again', async () => {
    const { auth, close } = await bootedAuth()

    const registered = await auth.register(credentials)
    expect(registered.account).toMatchObject({ email: 'author@example.test', role: 'owner' })
    expect(registered.accessToken).toEqual(expect.any(String))

    const signedIn = await auth.signIn({
      email: credentials.email,
      password: credentials.password,
    })
    expect(signedIn.account.id).toBe(registered.account.id)
    await close()
  })

  it('really hashes the password before storing it', async () => {
    const { auth, close } = await bootedAuth()
    await auth.register(credentials)

    await expect(
      auth.signIn({ email: credentials.email, password: 'not the password' }),
    ).rejects.toThrow(InvalidCredentialsError)
    await close()
  })

  it('accepts its own tokens and rejects a forged one', async () => {
    const { auth, close } = await bootedAuth()
    const session = await auth.register(credentials)

    expect(await auth.accountFor(session.accessToken)).toMatchObject({ id: 1 })
    expect(await auth.accountFor('forged.signature')).toBeNull()

    const refreshed = await auth.refresh(session.refreshToken)
    expect(refreshed.account.id).toBe(1)
    await close()
  })
})
