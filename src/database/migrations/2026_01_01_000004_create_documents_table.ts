import type { Migration, SchemaOperations } from '@xmled/database'

/**
 * Creates the table the server uses to store documents and their owners.
 */
export class CreateDocumentsTable implements Migration {
  /** {@inheritDoc Migration.name} */
  public readonly name = '2026_01_01_000004_create_documents_table'

  /** {@inheritDoc Migration.up} */
  public async up(schema: SchemaOperations): Promise<void> {
    await schema.create('documents', (table) => {
      table.id()
      table.integer('user_id')
      table.string('document_id')
      table.string('path')
      table.string('title')
      table.json('content')
      table.timestamps()
      table.unique('user_id', 'document_id')
      table.foreign('user_id', 'users')
    })
  }

  /** {@inheritDoc Migration.down} */
  public async down(schema: SchemaOperations): Promise<void> {
    await schema.drop('documents')
  }
}
