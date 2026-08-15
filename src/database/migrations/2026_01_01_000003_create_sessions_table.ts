import type { Migration, SchemaOperations } from '@xmled/database'

/**
 * Creates the table holding the return point of each workspace.
 */
export class CreateSessionsTable implements Migration {
  /** {@inheritDoc Migration.name} */
  public readonly name = '2026_01_01_000003_create_sessions_table'

  /** {@inheritDoc Migration.up} */
  public async up(schema: SchemaOperations): Promise<void> {
    await schema.create('sessions', (table) => {
      table.id()
      table.string('workspace_root').unique()
      table.json('snapshot')
      table.timestamp('saved_at')
    })
  }

  /** {@inheritDoc Migration.down} */
  public async down(schema: SchemaOperations): Promise<void> {
    await schema.drop('sessions')
  }
}
