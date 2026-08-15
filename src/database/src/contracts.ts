/**
 * SQL dialect a connection speaks.
 */
export type SqlDialect = 'sqlite' | 'postgres'

/**
 * Value that can be bound to a statement placeholder.
 */
export type SqlValue = string | number | boolean | null

/**
 * Minimal database boundary used by the migration runner and the repositories.
 *
 * Keeping it this small is what lets the desktop run on SQLite and the server
 * on PostgreSQL without a second implementation of anything above it.
 */
export interface DatabaseConnection {
  /** Dialect the connection speaks, used by the schema builder. */
  readonly dialect: SqlDialect

  /**
   * Runs a statement that returns no rows.
   *
   * Placeholders are written `?` whatever the dialect; a driver that expects
   * another form translates them.
   *
   * @param sql - Statement to run.
   * @param params - Values bound to the placeholders.
   */
  execute(sql: string, params?: readonly SqlValue[]): Promise<void>

  /**
   * Runs a query.
   *
   * @param sql - Query to run.
   * @param params - Values bound to the placeholders.
   * @returns The returned rows.
   */
  query<T>(sql: string, params?: readonly SqlValue[]): Promise<T[]>

  /**
   * Runs a unit of work, rolling back when it throws.
   *
   * @param work - Statements to run atomically.
   * @returns The value of the unit of work produced.
   */
  transaction<T>(work: () => Promise<T>): Promise<T>

  /**
   * Releases the underlying handle.
   */
  close(): Promise<void>
}

/**
 * One reversible change to the schema.
 *
 * Migrations are ordered by their file name, which starts with a timestamp —
 * the same convention Laravel uses.
 */
export interface Migration {
  /** File-name-derived identifier, unique and sortable. */
  readonly name: string

  /**
   * Applies the change.
   *
   * @param schema - Builder issuing the statements.
   */
  up(schema: SchemaOperations): Promise<void>

  /**
   * Reverts the change.
   *
   * @param schema - Builder issuing the statements.
   */
  down(schema: SchemaOperations): Promise<void>
}

/**
 * Operations a migration may perform.
 */
export interface SchemaOperations {
  /**
   * Creates a table.
   *
   * @param table - Name of the table.
   * @param define - Declares the columns and indexes.
   */
  create(table: string, define: (blueprint: TableBlueprint) => void): Promise<void>

  /**
   * Drops a table when it exists.
   *
   * @param table - Name of the table.
   */
  drop(table: string): Promise<void>

  /**
   * Runs a raw statement for the cases the builder does not cover.
   *
   * @param sql - Statement to run.
   */
  raw(sql: string): Promise<void>
}

/**
 * Column and index declarations of a table.
 */
export interface TableBlueprint {
  /**
   * Adds an auto-incrementing primary key named `id`.
   */
  id(): ColumnBuilder

  /**
   * Adds a text column.
   *
   * @param name - Name of the column.
   * @returns The column, for further constraints.
   */
  string(name: string): ColumnBuilder

  /**
   * Adds an integer column.
   *
   * @param name - Name of the column.
   * @returns The column, for further constraints.
   */
  integer(name: string): ColumnBuilder

  /**
   * Adds a boolean column.
   *
   * @param name - Name of the column.
   * @returns The column, for further constraints.
   */
  boolean(name: string): ColumnBuilder

  /**
   * Adds a JSON document column.
   *
   * @param name - Name of the column.
   * @returns The column, for further constraints.
   */
  json(name: string): ColumnBuilder

  /**
   * Adds a timestamp column.
   *
   * @param name - Name of the column.
   * @returns The column, for further constraints.
   */
  timestamp(name: string): ColumnBuilder

  /**
   * Adds the `created_at` and `updated_at` columns.
   */
  timestamps(): void

  /**
   * Adds an index over one or more columns.
   *
   * @param columns - Columns of the index.
   */
  index(...columns: string[]): void

  /**
   * Adds a unique index over one or more columns.
   *
   * @param columns - Columns of the index.
   */
  unique(...columns: string[]): void

  /**
   * Adds a foreign key referencing another table.
   *
   * @param column - Column holding the key.
   * @param table - Referenced table.
   * @param onDelete - Referential action, `CASCADE` by default.
   */
  foreign(column: string, table: string, onDelete?: string): void
}

/**
 * Fluent constraints of a single column.
 */
export interface ColumnBuilder {
  /**
   * Marks the column as nullable.
   *
   * @returns The column, for chaining.
   */
  nullable(): ColumnBuilder

  /**
   * Gives the column a default value.
   *
   * @param value - Default written into the schema.
   * @returns The column, for chaining.
   */
  default(value: SqlValue): ColumnBuilder

  /**
   * Marks the column unique.
   *
   * @returns The column, for chaining.
   */
  unique(): ColumnBuilder

  /**
   * Marks the column as the primary key.
   *
   * @returns The column, for chaining.
   */
  primary(): ColumnBuilder
}
