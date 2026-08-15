import type { DatabaseConnection, SchemaOperations, TableBlueprint } from '../contracts'
import { Blueprint } from './blueprint'

/**
 * Issues schema statements against a connection.
 *
 * Migrations receive this object and never see SQL, which is what keeps them
 * portable between SQLite on the desktop and PostgreSQL on the server.
 */
export class SchemaBuilder implements SchemaOperations {
  /**
   * Creates the builder.
   *
   * @param connection - Connection the statements are run on.
   */
  public constructor(private readonly connection: DatabaseConnection) {}

  /** {@inheritDoc SchemaOperations.create} */
  public async create(table: string, define: (blueprint: TableBlueprint) => void): Promise<void> {
    const blueprint = new Blueprint(table, this.connection.dialect)
    define(blueprint)
    for (const statement of blueprint.toSql()) {
      await this.connection.execute(statement)
    }
  }

  /** {@inheritDoc SchemaOperations.drop} */
  public async drop(table: string): Promise<void> {
    await this.connection.execute(`DROP TABLE IF EXISTS ${table}`)
  }

  /** {@inheritDoc SchemaOperations.raw} */
  public async raw(sql: string): Promise<void> {
    await this.connection.execute(sql)
  }
}
