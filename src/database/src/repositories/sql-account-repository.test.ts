import { NodeSqliteConnection } from '@xmled/testing'
import { migrations } from '../../migrations'
import { Migrator } from '@xmled/database'
import { SqlAccountRepository } from '@xmled/database'
import { SqlitePreferencesRepository } from '@xmled/database'
import { SqliteSessionRepository } from '@xmled/database'

async function migratedDatabase(): Promise<NodeSqliteConnection> {
  const connection = new NodeSqliteConnection()
  await new Migrator(connection, migrations).up()
  return connection
}

describe('the schema on a real engine', () => {
  it('applies every migration', async () => {
    const connection = await migratedDatabase()

    const tables = await connection.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )

    expect(tables.map((row) => row.name)).toEqual(
      expect.arrayContaining(['documents', 'migrations', 'preferences', 'sessions', 'users']),
    )
    await connection.close()
  })

  it('is idempotent across restarts', async () => {
    const connection = await migratedDatabase()

    expect(await new Migrator(connection, migrations).up()).toEqual([])
    await connection.close()
  })

  it('rolls a failed transaction back', async () => {
    const connection = await migratedDatabase()

    await expect(
      connection.transaction(async () => {
        await connection.execute(
          'INSERT INTO users (email, name, password_hash, role) VALUES (?, ?, ?, ?)',
          ['ghost@example.test', 'Ghost', 'hash', 'editor'],
        )
        throw new Error('deliberate failure')
      }),
    ).rejects.toThrow('deliberate failure')

    expect(await connection.query('SELECT id FROM users')).toEqual([])
    await connection.close()
  })
})

describe('SqlAccountRepository', () => {
  it('stores and reads an account back', async () => {
    const connection = await migratedDatabase()
    const accounts = new SqlAccountRepository(connection, { now: () => 1_700_000_000_000 })

    const created = await accounts.create({
      email: 'Author@Example.test',
      name: 'Author',
      passwordHash: 'hashed',
      role: 'owner',
    })

    expect(created).toMatchObject({ id: 1, email: 'author@example.test', role: 'owner' })
    expect(await accounts.findById(1)).toMatchObject({ name: 'Author' })
    await connection.close()
  })

  it('finds an account whatever the case of the address', async () => {
    const connection = await migratedDatabase()
    const accounts = new SqlAccountRepository(connection)
    await accounts.create({ email: 'author@example.test', name: 'A', passwordHash: 'h' })

    expect(await accounts.findByEmail('AUTHOR@EXAMPLE.TEST')).toMatchObject({
      passwordHash: 'h',
    })
    await connection.close()
  })

  it('reports an unknown account as null', async () => {
    const connection = await migratedDatabase()
    const accounts = new SqlAccountRepository(connection)

    expect(await accounts.findByEmail('nobody@example.test')).toBeNull()
    expect(await accounts.findById(404)).toBeNull()
    await connection.close()
  })

  it('refuses a duplicate address at the database level', async () => {
    const connection = await migratedDatabase()
    const accounts = new SqlAccountRepository(connection)
    await accounts.create({ email: 'author@example.test', name: 'A', passwordHash: 'h' })

    await expect(
      accounts.create({ email: 'author@example.test', name: 'B', passwordHash: 'h' }),
    ).rejects.toThrow()
    await connection.close()
  })
})

describe('desktop repositories on a real engine', () => {
  it('round-trips the preferences', async () => {
    const connection = await migratedDatabase()
    const preferences = new SqlitePreferencesRepository(connection)

    const stored = { ...(await preferences.load()), theme: 'dark' as const, fontSize: 18 }
    await preferences.save(stored)

    expect(await preferences.load()).toMatchObject({ theme: 'dark', fontSize: 18 })
    await connection.close()
  })

  it('overwrites the settings instead of appending rows', async () => {
    const connection = await migratedDatabase()
    const preferences = new SqlitePreferencesRepository(connection)

    await preferences.save({ ...(await preferences.load()), fontSize: 15 })
    await preferences.save({ ...(await preferences.load()), fontSize: 16 })

    const rows = await connection.query<{ count: number }>(
      "SELECT COUNT(*) as count FROM preferences WHERE key = 'fontSize'",
    )
    expect(rows[0]?.count).toBe(1)
    expect((await preferences.load()).fontSize).toBe(16)
    await connection.close()
  })

  it('round-trips the return point', async () => {
    const connection = await migratedDatabase()
    const sessions = new SqliteSessionRepository(connection)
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
    const rows = await connection.query<{ count: number }>('SELECT COUNT(*) as count FROM sessions')
    expect(rows[0]?.count).toBe(1)
    await connection.close()
  })
})
