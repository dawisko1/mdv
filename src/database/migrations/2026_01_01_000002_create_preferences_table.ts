import type { Migration, SchemaOperations } from '@xmled/database'

/**
 * Creates the key/value table backing the desktop preference system.
 */
export class CreatePreferencesTable implements Migration {
  /** {@inheritDoc Migration.name} */
  public readonly name = '2026_01_01_000002_create_preferences_table'

  /** {@inheritDoc Migration.up} */
  public async up(schema: SchemaOperations): Promise<void> {
    await schema.create('preferences', (table) => {
      table.id()
      table.string('scope').default('local')
      table.string('key')
      table.json('value')
      table.timestamp('updated_at').nullable()
      table.unique('scope', 'key')
    })
  }

  /** {@inheritDoc Migration.down} */
  public async down(schema: SchemaOperations): Promise<void> {
    await schema.drop('preferences')
  }
}
