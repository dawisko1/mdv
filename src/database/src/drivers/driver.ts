import type { SchemaOperations } from '../contracts'

/**
 * A stored record: field names to values.
 *
 * Deliberately loose — a driver moves records, it does not interpret them.
 * Repositories map records onto domain models and back.
 */
export type Record_ = Readonly<Record<string, unknown>>

/**
 * Ordering applied to a query.
 *
 * @typeParam T - Shape of the stored record.
 */
export interface Order<T> {
  /** Field to order by. */
  readonly field: keyof T & string
  /** Direction, ascending by default. */
  readonly direction?: 'asc' | 'desc'
}

/**
 * What a repository asks a collection for.
 *
 * The language is intentionally small: equality matching, ordering and a
 * limit. Anything a repository cannot express with it is a signal to extend
 * this vocabulary for every driver, rather than to reach past the driver into
 * one engine's query language.
 *
 * @typeParam T - Shape of the stored record.
 */
export interface Criteria<T> {
  /** Fields that must match exactly. */
  readonly where?: Partial<T>
  /** Ordering of the results. */
  readonly orderBy?: Order<T>
  /** Largest number of records to return. */
  readonly limit?: number
}

/**
 * A named set of records.
 *
 * Backed by a table on a SQL engine, by a map in memory, and by whatever a
 * future engine offers — the repository above cannot tell.
 *
 * @typeParam T - Shape of the stored record.
 */
export interface Collection<T extends Record_> {
  /**
   * Reads the matching records.
   *
   * @param criteria - What to match, how to order, how many to take.
   * @returns The records found.
   */
  find(criteria?: Criteria<T>): Promise<T[]>

  /**
   * Reads the first matching record.
   *
   * @param criteria - What to match and how to order.
   * @returns The record, or `null` when nothing matches.
   */
  findOne(criteria?: Criteria<T>): Promise<T | null>

  /**
   * Adds a record.
   *
   * @param record - Fields to store.
   */
  insert(record: Partial<T>): Promise<void>

  /**
   * Adds a record, replacing the one that clashes on the given fields.
   *
   * @param record - Fields to store.
   * @param conflictOn - Fields that identify an existing record.
   */
  upsert(record: Partial<T>, conflictOn: readonly (keyof T & string)[]): Promise<void>

  /**
   * Changes the matching records.
   *
   * @param where - Fields that must match exactly.
   * @param changes - Fields to replace.
   */
  update(where: Partial<T>, changes: Partial<T>): Promise<void>

  /**
   * Deletes the matching records.
   *
   * @param where - Fields that must match exactly.
   */
  remove(where: Partial<T>): Promise<void>

  /**
   * Counts the matching records.
   *
   * @param where - Fields that must match exactly.
   * @returns How many records match.
   */
  count(where?: Partial<T>): Promise<number>
}

/**
 * The persistence engine, behind one abstraction.
 *
 * This is the layer repositories talk to. Nothing above a driver names an
 * engine, writes a statement, or imports an engine's client library, so
 * swapping PostgreSQL for SQLite — or for something that is not SQL at all —
 * is a binding in the composition root (ADR 017).
 */
export interface PersistenceDriver {
  /** Diagnostic name of the engine, such as `postgres`. */
  readonly name: string

  /** Schema operations, used by the migration runner. */
  readonly schema: SchemaOperations

  /**
   * Opens a collection.
   *
   * @param name - Name of the collection.
   * @returns The collection, created lazily where the engine allows it.
   */
  collection<T extends Record_>(name: string): Collection<T>

  /**
   * Runs a unit of work atomically where the engine supports it.
   *
   * @param work - Operations to run together.
   * @returns The value the unit of work produced.
   */
  transaction<T>(work: () => Promise<T>): Promise<T>

  /**
   * Releases the underlying resources.
   */
  close(): Promise<void>
}

/**
 * Settings a driver needs to reach its engine.
 *
 * Every field is optional because each engine reads a different subset; the
 * composition root supplies what its chosen driver requires.
 */
export interface DriverSettings {
  /** Host name, for a networked engine. */
  readonly host?: string
  /** Port, for a networked engine. */
  readonly port?: number
  /** Database or namespace name. */
  readonly database?: string
  /** Login user. */
  readonly user?: string
  /** Password of the login user. */
  readonly password?: string
  /** File path, for an embedded engine. */
  readonly file?: string
}

/**
 * Builds a driver from its settings.
 *
 * Registered by the composition root, which is the only layer allowed to name
 * an engine's client library.
 */
export type DriverBuilder = (settings: DriverSettings) => Promise<PersistenceDriver>

/**
 * The drivers a host can supply, keyed by name.
 */
export type DriverRegistry = Readonly<Record<string, DriverBuilder>>

/**
 * Raised when the configured driver is not registered.
 */
export class UnknownDriverError extends Error {
  /**
   * Creates the error.
   *
   * @param name - Driver named by the configuration.
   * @param available - Drivers the host registered.
   */
  public constructor(name: string, available: readonly string[]) {
    super(
      `No persistence driver named "${name}". This host registered: ${
        available.length > 0 ? available.join(', ') : 'none'
      }.`,
    )
    this.name = 'UnknownDriverError'
  }
}

/**
 * Builds the driver the settings name.
 *
 * @param registry - Drivers the host can supply.
 * @param name - Driver named by the configuration.
 * @param settings - Settings handed to the builder.
 * @returns The opened driver.
 * @throws UnknownDriverError when the host registered no such driver.
 */
export async function openDriver(
  registry: DriverRegistry,
  name: string,
  settings: DriverSettings,
): Promise<PersistenceDriver> {
  const build = registry[name]
  if (!build) {
    throw new UnknownDriverError(name, Object.keys(registry))
  }
  return build(settings)
}
