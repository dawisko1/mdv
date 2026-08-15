import type { DatabaseConnection, SqlValue } from '@xmled/database'

interface LedgerEntry {
  readonly id: number
  readonly name: string
  readonly batch: number
}

/**
 * Connection stub for migration tests.
 *
 * It records every statement and answers only the queries the migration runner
 * issues, which is enough to test the runner without a database server or a
 * native build in continuous integration.
 */
export class RecordingConnection implements DatabaseConnection {
  /** {@inheritDoc @xmled/database#DatabaseConnection.dialect} */
  public readonly dialect: 'sqlite' | 'postgres'

  /** Every statement executed, in order. */
  public readonly statements: string[] = []

  private readonly ledger: LedgerEntry[] = []

  private nextId = 1

  /**
   * Creates the stub.
   *
   * @param dialect - Dialect the recorded SQL is rendered for.
   */
  public constructor(dialect: 'sqlite' | 'postgres' = 'sqlite') {
    this.dialect = dialect
  }

  /** {@inheritDoc @xmled/database#DatabaseConnection.execute} */
  public async execute(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    this.statements.push(sql.replace(/\s+/g, ' ').trim())
    if (sql.startsWith('INSERT INTO migrations')) {
      this.ledger.push({ id: this.nextId++, name: String(params[0]), batch: Number(params[1]) })
    }
    if (sql.startsWith('DELETE FROM migrations')) {
      const index = this.ledger.findIndex((entry) => entry.name === String(params[0]))
      if (index >= 0) {
        this.ledger.splice(index, 1)
      }
    }
  }

  /** {@inheritDoc @xmled/database#DatabaseConnection.query} */
  public async query<T>(sql: string): Promise<T[]> {
    if (sql.includes('MAX(batch)')) {
      const highest = this.ledger.reduce((max, entry) => Math.max(max, entry.batch), 0)
      return [{ batch: highest }] as unknown as T[]
    }
    if (sql.includes('FROM migrations')) {
      return [...this.ledger] as unknown as T[]
    }
    return []
  }

  /** {@inheritDoc @xmled/database#DatabaseConnection.transaction} */
  public async transaction<T>(work: () => Promise<T>): Promise<T> {
    return work()
  }

  /** {@inheritDoc @xmled/database#DatabaseConnection.close} */
  public async close(): Promise<void> {
    this.statements.length = 0
  }
}
