import type { DatabaseConnection, SqlValue } from '../contracts'

/**
 * Shape of the `better-sqlite3` handle this driver uses.
 */
export interface SqliteHandle {
  prepare(sql: string): {
    run(...params: readonly SqlValue[]): unknown
    all(...params: readonly SqlValue[]): unknown[]
  }
  exec(sql: string): unknown
  pragma(source: string): unknown
  close(): void
}

/**
 * Constructor of the native driver, injected by the host.
 */
export type SqliteDriver = new (path: string) => SqliteHandle

/**
 * SQLite connection used by the desktop application.
 *
 * The native driver is injected rather than imported, so this package stays
 * importable from a renderer, a test, or a bundler that cannot resolve native
 * modules. The driver itself is synchronous; the asynchronous signatures come
 * from {@link DatabaseConnection}, which also has to fit a network database.
 */
export class SqliteConnection implements DatabaseConnection {
  /** {@inheritDoc DatabaseConnection.dialect} */
  public readonly dialect = 'sqlite'

  private readonly handle: SqliteHandle

  /**
   * Opens a database file, creating it when missing.
   *
   * @param driver - Native driver constructor, usually `better-sqlite3`.
   * @param file - Absolute path of the database file.
   */
  public constructor(driver: SqliteDriver, file: string) {
    this.handle = new driver(file)
    this.handle.pragma('journal_mode = WAL')
    this.handle.pragma('foreign_keys = ON')
  }

  /** {@inheritDoc DatabaseConnection.execute} */
  public async execute(sql: string, params: readonly SqlValue[] = []): Promise<void> {
    if (params.length === 0) {
      this.handle.exec(sql)
      return
    }
    this.handle.prepare(sql).run(...params)
  }

  /** {@inheritDoc DatabaseConnection.query} */
  public async query<T>(sql: string, params: readonly SqlValue[] = []): Promise<T[]> {
    return this.handle.prepare(sql).all(...params) as T[]
  }

  /**
   * Runs a unit of work between `BEGIN` and `COMMIT`.
   *
   * The driver's own `transaction()` helper cannot wrap asynchronous work, so
   * the boundaries are issued explicitly.
   *
   * @param work - Statements to run atomically.
   * @returns The value of the unit of work produced.
   */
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

  /** {@inheritDoc DatabaseConnection.close} */
  public async close(): Promise<void> {
    this.handle.close()
  }
}
