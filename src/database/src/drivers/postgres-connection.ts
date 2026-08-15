import type { DatabaseConnection, SqlValue } from '../contracts'

/**
 * Result of one query, as `pg` returns it.
 */
export interface PgResult {
  rows: unknown[]
}

/**
 * Connection checked out of the pool for a transaction.
 */
export interface PgClient {
  query(sql: string, params?: readonly SqlValue[]): Promise<PgResult>
  release(): void
}

/**
 * Subset of the `pg` pool this driver uses.
 */
export interface PgPool {
  query(sql: string, params?: readonly SqlValue[]): Promise<PgResult>
  connect(): Promise<PgClient>
  end(): Promise<void>
}

/**
 * Settings needed to reach the server database.
 */
export interface PostgresSettings {
  /** Host name of the server. */
  readonly host: string
  /** Port of the server. */
  readonly port: number
  /** Database name. */
  readonly database: string
  /** Login user. */
  readonly user: string
  /** Password of the login user. */
  readonly password: string
  /** Largest number of connections kept open. */
  readonly max?: number
}

/**
 * PostgreSQL connection used by the server.
 *
 * The pool is injected the same way the SQLite driver is, so this package
 * never imports `pg` and stays loadable in a renderer or a test.
 */
export class PostgresConnection implements DatabaseConnection {
  /** {@inheritDoc DatabaseConnection.dialect} */
  public readonly dialect = 'postgres'

  /**
   * Wraps an existing pool.
   *
   * @param pool - Pool created by the host from the `pg` package.
   */
  public constructor(private readonly pool: PgPool) {}

  /** {@inheritDoc DatabaseConnection.execute} */
  public async execute(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    await this.pool.query(toPositional(sql), params)
  }

  /** {@inheritDoc DatabaseConnection.query} */
  public async query<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    const result = await this.pool.query(toPositional(sql), params)
    return result.rows as T[]
  }

  /**
   * Runs a unit of work on a single client, rolling back when it throws.
   *
   * @param work - Statements to run atomically.
   * @returns The value of the unit of work produced.
   */
  public async transaction<T>(work: () => Promise<T>): Promise<T> {
    const client = await this.pool.connect()
    try {
      await client.query('BEGIN')
      const result = await work()
      await client.query('COMMIT')
      return result
    } catch (failure) {
      await client.query('ROLLBACK')
      throw failure
    } finally {
      client.release()
    }
  }

  /** {@inheritDoc DatabaseConnection.close} */
  public async close(): Promise<void> {
    await this.pool.end()
  }
}

/**
 * Rewrites `?` placeholders into the `$n` form PostgreSQL expects.
 *
 * Repositories are written once, against the SQLite-style syntax; translating
 * here is what keeps a single statement valid on both servers.
 *
 * @param sql - Statement using `?` placeholders.
 * @returns The statement using positional placeholders.
 */
export function toPositional(sql: string): string {
  let index = 0
  return sql.replace(/\?/g, () => {
    index += 1
    return `$${index}`
  })
}
