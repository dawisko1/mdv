import { DatabaseSync } from 'node:sqlite'
import type { DatabaseConnection, SqlValue } from '@xmled/database'

/**
 * Connection backed by the SQLite engine built into Node.
 *
 * It gives the suites a real SQL engine — real parsing, real constraints, real
 * transactions — without a native module to compile, which is what lets the
 * migrations and the SQL repositories be tested rather than mocked.
 */
export class NodeSqliteConnection implements DatabaseConnection {
  /** {@inheritDoc @xmled/database#DatabaseConnection.dialect} */
  public readonly dialect = 'sqlite'

  private readonly handle: DatabaseSync

  /**
   * Opens a database.
   *
   * @param file - Path of the database, in memory by default.
   */
  public constructor(file = ':memory:') {
    this.handle = new DatabaseSync(file)
    this.handle.exec('PRAGMA foreign_keys = ON')
  }

  /** {@inheritDoc @xmled/database#DatabaseConnection.execute} */
  public async execute(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    if (params.length === 0) {
      this.handle.exec(sql)
      return
    }
    this.handle.prepare(sql).run(...toBindings(params))
  }

  /** {@inheritDoc @xmled/database#DatabaseConnection.query} */
  public async query<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    return this.handle.prepare(sql).all(...toBindings(params)) as T[]
  }

  /** {@inheritDoc @xmled/database#DatabaseConnection.transaction} */
  public async transaction<T>(work: () => Promise<T>): Promise<T> {
    this.handle.exec('BEGIN')
    try {
      const result = await work()
      this.handle.exec('COMMIT')
      return result
    } catch (failure) {
      this.handle.exec('ROLLBACK')
      throw failure
    }
  }

  /** {@inheritDoc @xmled/database#DatabaseConnection.close} */
  public async close(): Promise<void> {
    this.handle.close()
  }
}

/** Maps the values the repositories bind onto what the engine accepts. */
function toBindings(params: readonly SqlValue[]): (string | number | null)[] {
  return params.map((value) => (typeof value === 'boolean' ? Number(value) : value))
}
