import type { ColumnBuilder, SqlDialect, SqlValue, TableBlueprint } from '../contracts'

interface ColumnDefinition {
  readonly name: string
  readonly type: string
  nullable: boolean
  unique: boolean
  primary: boolean
  autoIncrement: boolean
  defaultValue?: SqlValue
}

/**
 * Collects the columns and indexes of one table and renders them as SQL.
 */
export class Blueprint implements TableBlueprint {
  private readonly columns: ColumnDefinition[] = []

  private readonly indexes: { readonly columns: string[]; readonly unique: boolean }[] = []

  private readonly foreignKeys: string[] = []

  /**
   * Creates the blueprint.
   *
   * @param table - Name of the table being defined.
   * @param dialect - Dialect the SQL is rendered for.
   */
  public constructor(
    private readonly table: string,
    private readonly dialect: SqlDialect,
  ) {}

  /** {@inheritDoc TableBlueprint.id} */
  public id(): ColumnBuilder {
    const definition = this.define('id', this.dialect === 'sqlite' ? 'INTEGER' : 'BIGSERIAL')
    definition.primary = true
    definition.autoIncrement = this.dialect === 'sqlite'
    return this.builderFor(definition)
  }

  /** {@inheritDoc TableBlueprint.string} */
  public string(name: string): ColumnBuilder {
    return this.add(name, this.dialect === 'sqlite' ? 'TEXT' : 'VARCHAR(255)')
  }

  /** {@inheritDoc TableBlueprint.integer} */
  public integer(name: string): ColumnBuilder {
    return this.add(name, this.dialect === 'sqlite' ? 'INTEGER' : 'BIGINT')
  }

  /** {@inheritDoc TableBlueprint.boolean} */
  public boolean(name: string): ColumnBuilder {
    return this.add(name, this.dialect === 'sqlite' ? 'INTEGER' : 'BOOLEAN')
  }

  /** {@inheritDoc TableBlueprint.json} */
  public json(name: string): ColumnBuilder {
    return this.add(name, this.dialect === 'sqlite' ? 'TEXT' : 'JSONB')
  }

  /** {@inheritDoc TableBlueprint.timestamp} */
  public timestamp(name: string): ColumnBuilder {
    return this.add(name, this.dialect === 'sqlite' ? 'INTEGER' : 'TIMESTAMPTZ')
  }

  /** {@inheritDoc TableBlueprint.timestamps} */
  public timestamps(): void {
    this.timestamp('created_at').nullable()
    this.timestamp('updated_at').nullable()
  }

  /** {@inheritDoc TableBlueprint.index} */
  public index(...columns: string[]): void {
    this.indexes.push({ columns, unique: false })
  }

  /** {@inheritDoc TableBlueprint.unique} */
  public unique(...columns: string[]): void {
    this.indexes.push({ columns, unique: true })
  }

  /** {@inheritDoc TableBlueprint.foreign} */
  public foreign(column: string, table: string, onDelete = 'CASCADE'): void {
    this.foreignKeys.push(`FOREIGN KEY (${column}) REFERENCES ${table}(id) ON DELETE ${onDelete}`)
  }

  /**
   * Renders the statements creating the table and its indexes.
   *
   * @returns The statements, in execution order.
   */
  public toSql(): string[] {
    const definitions = [
      ...this.columns.map((column) => this.renderColumn(column)),
      ...this.foreignKeys,
    ]
    const statements = [
      `CREATE TABLE IF NOT EXISTS ${this.table} (\n  ${definitions.join(',\n  ')}\n)`,
    ]
    for (const index of this.indexes) {
      const name = `${this.table}_${index.columns.join('_')}_${index.unique ? 'unique' : 'index'}`
      statements.push(
        `CREATE ${index.unique ? 'UNIQUE ' : ''}INDEX IF NOT EXISTS ${name} ON ${this.table} (${index.columns.join(', ')})`,
      )
    }
    return statements
  }

  /** Appends a column definition and returns its fluent builder. */
  private add(name: string, type: string): ColumnBuilder {
    return this.builderFor(this.define(name, type))
  }

  /** Appends a column definition. */
  private define(name: string, type: string): ColumnDefinition {
    const definition: ColumnDefinition = {
      name,
      type,
      nullable: false,
      unique: false,
      primary: false,
      autoIncrement: false,
    }
    this.columns.push(definition)
    return definition
  }

  /** Builds the fluent constraint API of one column. */
  private builderFor(definition: ColumnDefinition): ColumnBuilder {
    const builder: ColumnBuilder = {
      nullable: () => {
        definition.nullable = true
        return builder
      },
      default: (value: SqlValue) => {
        definition.defaultValue = value
        return builder
      },
      unique: () => {
        definition.unique = true
        return builder
      },
      primary: () => {
        definition.primary = true
        return builder
      },
    }
    return builder
  }

  /** Renders one column definition. */
  private renderColumn(column: ColumnDefinition): string {
    const parts = [column.name, column.type]
    if (column.primary) {
      parts.push('PRIMARY KEY')
      if (column.autoIncrement) {
        parts.push('AUTOINCREMENT')
      }
    }
    if (!column.nullable && !column.primary) {
      parts.push('NOT NULL')
    }
    if (column.unique && !column.primary) {
      parts.push('UNIQUE')
    }
    if (column.defaultValue !== undefined) {
      parts.push(`DEFAULT ${renderDefault(column.defaultValue)}`)
    }
    return parts.join(' ')
  }
}

/** Renders a default value as a SQL literal. */
function renderDefault(value: SqlValue): string {
  if (value === null) {
    return 'NULL'
  }
  if (typeof value === 'string') {
    return `'${value.replace(/'/g, "''")}'`
  }
  if (typeof value === 'boolean') {
    return value ? '1' : '0'
  }
  return String(value)
}
