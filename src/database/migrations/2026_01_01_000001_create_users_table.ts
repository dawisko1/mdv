import type { Migration, SchemaOperations } from '@xmled/database'

/**
 * Creates the account table used by the API from phase two on.
 */
export class CreateUsersTable implements Migration {
  /** {@inheritDoc Migration.name} */
  public readonly name = '2026_01_01_000001_create_users_table'

  /** {@inheritDoc Migration.up} */
  public async up(schema: SchemaOperations): Promise<void> {
    await schema.create('users', (table) => {
      table.id()
      table.string('email').unique()
      table.string('name')
      table.string('password_hash')
      table.string('role').default('editor')
      table.timestamps()
      table.index('email')
    })
  }

  /** {@inheritDoc Migration.down} */
  public async down(schema: SchemaOperations): Promise<void> {
    await schema.drop('users')
  }
}
