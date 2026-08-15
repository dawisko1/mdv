import type { DatabaseConnection } from '@xmled/database'

/**
 * Populates a fresh database with the rows a developer needs to start.
 *
 * Seeds are idempotent: running them twice leaves the same rows behind.
 */
export interface Seeder {
  /** Diagnostic name of the seeder. */
  readonly name: string

  /**
   * Inserts the rows.
   *
   * @param connection - Database to populate.
   */
  run(connection: DatabaseConnection): Promise<void>
}

/**
 * Creates the local development account.
 *
 * The hash is a placeholder: the API replaces it on the first password change, and
 * no secret is ever committed.
 */
export class DevelopmentUserSeeder implements Seeder {
  /** {@inheritDoc Seeder.name} */
  public readonly name = 'development-user'

  /** {@inheritDoc Seeder.run} */
  public async run(connection: DatabaseConnection): Promise<void> {
    const existing = await connection.query<{ id: number }>(
      'SELECT id FROM users WHERE email = ?',
      ['dev@example.test'],
    )
    if (existing.length > 0) {
      return
    }
    const now = Date.now()
    await connection.execute(
      `INSERT INTO users (email, name, password_hash, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      ['dev@example.test', 'Developer', 'set-on-first-login', 'owner', now, now],
    )
  }
}

/**
 * Every seeder, in run order.
 */
export const seeders: readonly Seeder[] = [new DevelopmentUserSeeder()]
