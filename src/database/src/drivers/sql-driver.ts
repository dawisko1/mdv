import type { DatabaseConnection, SchemaOperations, SqlValue } from '../contracts'
import { SchemaBuilder } from '../schema/schema-builder'
import type { Collection, Criteria, PersistenceDriver, Record_ } from './driver'

/**
 * Driver for the SQL engines.
 *
 * It is the only place in the product that writes a statement: everything
 * above it works in records and criteria. The statements use the subset both
 * SQLite and PostgreSQL accept, and the connection translates the placeholder
 * style, so one driver serves both engines.
 */
export class SqlDriver implements PersistenceDriver {
  /** {@inheritDoc PersistenceDriver.schema} */
  public readonly schema: SchemaOperations

  /**
   * Creates the driver.
   *
   * @param connection - Open connection to a SQL engine.
   * @param name - Diagnostic name of the engine.
   */
  public constructor(
    private readonly connection: DatabaseConnection,
    public readonly name: string = connection.dialect,
  ) {
    this.schema = new SchemaBuilder(connection)
  }

  /** {@inheritDoc PersistenceDriver.collection} */
  public collection<T extends Record_>(name: string): Collection<T> {
    return new SqlCollection<T>(this.connection, name)
  }

  /** {@inheritDoc PersistenceDriver.transaction} */
  public transaction<T>(work: () => Promise<T>): Promise<T> {
    return this.connection.transaction(work)
  }

  /** {@inheritDoc PersistenceDriver.close} */
  public close(): Promise<void> {
    return this.connection.close()
  }
}

/**
 * One table, addressed as a collection.
 *
 * @typeParam T - Shape of the stored row.
 */
class SqlCollection<T extends Record_> implements Collection<T> {
  /**
   * Creates the collection.
   *
   * @param connection - Connection statements run on.
   * @param table - Name of the table.
   */
  public constructor(
    private readonly connection: DatabaseConnection,
    private readonly table: string,
  ) {}

  /** {@inheritDoc Collection.find} */
  public async find(criteria: Criteria<T> = {}): Promise<T[]> {
    const filter = renderWhere(criteria.where)
    const order = criteria.orderBy
      ? ` ORDER BY ${criteria.orderBy.field} ${criteria.orderBy.direction === 'desc' ? 'DESC' : 'ASC'}`
      : ''
    const limit = criteria.limit === undefined ? '' : ` LIMIT ${Number(criteria.limit)}`
    return this.connection.query<T>(
      `SELECT * FROM ${this.table}${filter.clause}${order}${limit}`,
      filter.values,
    )
  }

  /** {@inheritDoc Collection.findOne} */
  public async findOne(criteria: Criteria<T> = {}): Promise<T | null> {
    const rows = await this.find({ ...criteria, limit: 1 })
    return rows[0] ?? null
  }

  /** {@inheritDoc Collection.insert} */
  public async insert(record: Partial<T>): Promise<void> {
    const columns = Object.keys(record)
    await this.connection.execute(
      `INSERT INTO ${this.table} (${columns.join(', ')}) VALUES (${placeholders(columns.length)})`,
      values(record),
    )
  }

  /** {@inheritDoc Collection.upsert} */
  public async upsert(
    record: Partial<T>,
    conflictOn: readonly (keyof T & string)[],
  ): Promise<void> {
    const columns = Object.keys(record)
    const updates = columns
      .filter((column) => !conflictOn.includes(column as keyof T & string))
      .map((column) => `${column} = excluded.${column}`)
    await this.connection.execute(
      `INSERT INTO ${this.table} (${columns.join(', ')}) VALUES (${placeholders(columns.length)})
       ON CONFLICT(${conflictOn.join(', ')}) DO UPDATE SET ${updates.join(', ')}`,
      values(record),
    )
  }

  /** {@inheritDoc Collection.update} */
  public async update(where: Partial<T>, changes: Partial<T>): Promise<void> {
    const assignments = Object.keys(changes).map((column) => `${column} = ?`)
    const filter = renderWhere(where)
    await this.connection.execute(
      `UPDATE ${this.table} SET ${assignments.join(', ')}${filter.clause}`,
      [...values(changes), ...filter.values],
    )
  }

  /** {@inheritDoc Collection.remove} */
  public async remove(where: Partial<T>): Promise<void> {
    const filter = renderWhere(where)
    await this.connection.execute(`DELETE FROM ${this.table}${filter.clause}`, filter.values)
  }

  /** {@inheritDoc Collection.count} */
  public async count(where: Partial<T> = {}): Promise<number> {
    const filter = renderWhere(where)
    const rows = await this.connection.query<{ total: number | string }>(
      `SELECT COUNT(*) as total FROM ${this.table}${filter.clause}`,
      filter.values,
    )
    return Number(rows[0]?.total ?? 0)
  }
}

/** Renders a `WHERE` clause and the values it binds. */
function renderWhere(where: Readonly<Record<string, unknown>> = {}): {
  readonly clause: string
  readonly values: SqlValue[]
} {
  const columns = Object.keys(where)
  if (columns.length === 0) {
    return { clause: '', values: [] }
  }
  return {
    clause: ` WHERE ${columns.map((column) => `${column} = ?`).join(' AND ')}`,
    values: values(where),
  }
}

/** Renders a placeholder list of the given length. */
function placeholders(count: number): string {
  return new Array<string>(count).fill('?').join(', ')
}

/** Narrows record values to what a statement can bind. */
function values(record: Readonly<Record<string, unknown>>): SqlValue[] {
  return Object.values(record).map((value) => {
    if (value === null || value === undefined) {
      return null
    }
    if (typeof value === 'boolean') {
      return value ? 1 : 0
    }
    if (typeof value === 'number' || typeof value === 'string') {
      return value
    }
    return JSON.stringify(value)
  })
}
