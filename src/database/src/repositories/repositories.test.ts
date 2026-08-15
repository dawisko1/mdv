import { NodeSqliteConnection } from '@xmled/testing'
import { migrations } from '../../migrations'
import { MemoryDriver } from '../drivers/memory-driver'
import { SqlDriver } from '../drivers/sql-driver'
import type { PersistenceDriver } from '../drivers/driver'
import { Migrator } from '../migrations/migrator'
import { AccountRepository } from './account-repository'
import { StoredPreferencesRepository } from './stored-preferences-repository'
import { StoredSessionRepository } from './stored-session-repository'

/** Opens a migrated engine of the named kind. */
async function migrated(build: () => PersistenceDriver): Promise<PersistenceDriver> {
  const driver = build()
  await new Migrator(driver, migrations).up()
  return driver
}

const drivers: readonly [string, () => PersistenceDriver][] = [
  ['memory', () => new MemoryDriver()],
  ['sqlite', () => new SqlDriver(new NodeSqliteConnection(), 'sqlite')],
]

/*
 * The repositories are written once, against the driver. Running the same
 * suite on every engine is what proves they never learned SQL.
 */
describe.each(drivers)('the repositories on the %s driver', (_name, build) => {
  it('stores an account and reads it back', async () => {
    const driver = await migrated(build)
    const accounts = new AccountRepository(driver, { now: () => 1_700_000_000_000 })

    const created = await accounts.create({
      email: 'Author@Example.test',
      name: 'Author',
      passwordHash: 'hashed',
      role: 'owner',
    })

    expect(created).toMatchObject({ email: 'author@example.test', role: 'owner' })
    expect(await accounts.findById(created.id)).toMatchObject({ name: 'Author' })
    await driver.close()
  })

  it('finds an account whatever the case of the address', async () => {
    const driver = await migrated(build)
    const accounts = new AccountRepository(driver)
    await accounts.create({ email: 'author@example.test', name: 'A', passwordHash: 'h' })

    expect(await accounts.findByEmail('AUTHOR@EXAMPLE.TEST')).toMatchObject({ passwordHash: 'h' })
    await driver.close()
  })

  it('reports an unknown account as null', async () => {
    const driver = await migrated(build)
    const accounts = new AccountRepository(driver)

    expect(await accounts.findByEmail('nobody@example.test')).toBeNull()
    expect(await accounts.findById(404)).toBeNull()
    await driver.close()
  })

  it('refuses a duplicate address', async () => {
    const driver = await migrated(build)
    const accounts = new AccountRepository(driver)
    await accounts.create({ email: 'author@example.test', name: 'A', passwordHash: 'h' })

    await expect(
      accounts.create({ email: 'author@example.test', name: 'B', passwordHash: 'h' }),
    ).rejects.toThrow()
    await driver.close()
  })

  it('round-trips the preferences without piling up records', async () => {
    const driver = await migrated(build)
    const preferences = new StoredPreferencesRepository(driver)

    await preferences.save({ ...(await preferences.load()), fontSize: 15 })
    await preferences.save({ ...(await preferences.load()), fontSize: 16, theme: 'dark' })

    expect(await preferences.load()).toMatchObject({ fontSize: 16, theme: 'dark' })
    expect(await driver.collection('preferences').count({ key: 'fontSize' })).toBe(1)
    await driver.close()
  })

  it('round-trips the return point, keeping one per workspace', async () => {
    const driver = await migrated(build)
    const sessions = new StoredSessionRepository(driver)
    const snapshot = {
      root: '/w',
      layout: { kind: 'leaf' as const, id: 'panel-root', tabs: [], activeTabId: null },
      activePanelId: 'panel-root',
      carets: { guide: 12 },
      savedAt: 1_700_000_000_000,
    }

    await sessions.save(snapshot)
    await sessions.save({ ...snapshot, carets: { guide: 20 } })

    expect(await sessions.load()).toMatchObject({ carets: { guide: 20 } })
    expect(await driver.collection('sessions').count()).toBe(1)
    await driver.close()
  })

  it('reports no return point on a first run', async () => {
    const driver = await migrated(build)

    expect(await new StoredSessionRepository(driver).load()).toBeNull()
    await driver.close()
  })
})
