import { RecordingConnection } from '@xmled/testing'
import { migrations } from '../../migrations'
import { Blueprint } from '@xmled/database'
import { toPositional } from '@xmled/database'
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

describe('Migrator', () => {
  it('applies pending migrations once', async () => {
    const migrator = new Migrator(new RecordingConnection(), migrations)

    const applied = await migrator.up()

    expect(applied).toHaveLength(migrations.length)
    expect(applied[0]).toBe('2026_01_01_000001_create_users_table')
    expect(await migrator.up()).toEqual([])
  })

  it('creates every table of the product', async () => {
    const connection = new RecordingConnection()
    await new Migrator(connection, migrations).up()

    const created = connection.statements.filter((sql) => sql.startsWith('CREATE TABLE')).join(' ')

    expect(created).toContain('users')
    expect(created).toContain('preferences')
    expect(created).toContain('sessions')
    expect(created).toContain('documents')
  })

  it('renders PostgreSQL types when the connection speaks postgres', async () => {
    const connection = new RecordingConnection('postgres')
    await new Migrator(connection, migrations).up()

    expect(connection.statements.join(' ')).toContain('BIGSERIAL')
  })

  it('reverts the last batch in reverse order', async () => {
    const migrator = new Migrator(new RecordingConnection(), migrations)
    await migrator.up()

    const reverted = await migrator.down()

    expect(reverted[0]).toBe('2026_01_01_000004_create_documents_table')
    expect((await migrator.status()).every((entry) => !entry.applied)).toBe(true)
  })

  it('reports what has been applied', async () => {
    const migrator = new Migrator(new RecordingConnection(), migrations)

    expect((await migrator.status()).every((entry) => !entry.applied)).toBe(true)
    await migrator.up()
    expect((await migrator.status()).every((entry) => entry.applied)).toBe(true)
  })
})
