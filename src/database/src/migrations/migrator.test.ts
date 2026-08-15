import { NodeSqliteConnection } from '@xmled/testing'
import { migrations } from '../../migrations'
import { Blueprint } from '../schema/blueprint'
import { toPositional } from '../drivers/postgres-connection'
import { MemoryDriver } from '../drivers/memory-driver'
import { SqlDriver } from '../drivers/sql-driver'
import type { PersistenceDriver } from '../drivers/driver'
import { Migrator } from './migrator'

describe('Blueprint', () => {
  it('renders a create statement for SQLite', () => {
    const blueprint = new Blueprint('notes', 'sqlite')
    blueprint.id()
    blueprint.string('title')
    blueprint.integer('size').nullable().default(0)
    blueprint.unique('title')

    const [create, index] = blueprint.toSql()

    expect(create).toContain('CREATE TABLE IF NOT EXISTS notes')
    expect(create).toContain('id INTEGER PRIMARY KEY AUTOINCREMENT')
    expect(create).toContain('title TEXT NOT NULL')
    expect(create).toContain('size INTEGER DEFAULT 0')
    expect(index).toBe('CREATE UNIQUE INDEX IF NOT EXISTS notes_title_unique ON notes (title)')
  })

  it('maps the column types to PostgreSQL', () => {
    const blueprint = new Blueprint('notes', 'postgres')
    blueprint.id()
    blueprint.json('payload')

    expect(blueprint.toSql()[0]).toContain('id BIGSERIAL PRIMARY KEY')
    expect(blueprint.toSql()[0]).toContain('payload JSONB')
  })
})

describe('placeholder translation', () => {
  it('rewrites every placeholder in order', () => {
    expect(toPositional('INSERT INTO users (a, b, c) VALUES (?, ?, ?)')).toBe(
      'INSERT INTO users (a, b, c) VALUES ($1, $2, $3)',
    )
  })

  it('leaves a statement without placeholders alone', () => {
    expect(toPositional('SELECT 1')).toBe('SELECT 1')
  })
})

const drivers: readonly [string, () => PersistenceDriver][] = [
  ['memory', () => new MemoryDriver()],
  ['sqlite', () => new SqlDriver(new NodeSqliteConnection(), 'sqlite')],
]

describe.each(drivers)('migrations on the %s driver', (_name, open) => {
  it('applies every migration once', async () => {
    const migrator = new Migrator(open(), migrations)

    const applied = await migrator.up()

    expect(applied).toHaveLength(migrations.length)
    expect(applied[0]).toBe('2026_01_01_000001_create_users_table')
    expect(await migrator.up()).toEqual([])
  })

  it('reverts the last batch in reverse order', async () => {
    const migrator = new Migrator(open(), migrations)
    await migrator.up()

    const reverted = await migrator.down()

    expect(reverted[0]).toBe('2026_01_01_000004_create_documents_table')
    expect((await migrator.status()).every((entry) => !entry.applied)).toBe(true)
  })

  it('reports what has been applied', async () => {
    const migrator = new Migrator(open(), migrations)

    expect((await migrator.status()).every((entry) => !entry.applied)).toBe(true)
    await migrator.up()
    expect((await migrator.status()).every((entry) => entry.applied)).toBe(true)
  })
})

describe('migrations on a SQL engine', () => {
  it('creates every table of the product', async () => {
    const connection = new NodeSqliteConnection()
    await new Migrator(new SqlDriver(connection, 'sqlite'), migrations).up()

    const tables = await connection.query<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    )

    expect(tables.map((row) => row.name)).toEqual(
      expect.arrayContaining(['documents', 'migrations', 'preferences', 'sessions', 'users']),
    )
    await connection.close()
  })
})
