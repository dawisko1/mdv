import type { PersistenceDriver } from '../src/drivers/driver'

/**
 * Populates a fresh database with the records a developer needs to start.
 *
 * Seeds are idempotent: running them twice leaves the same records behind, and
 * they work through the driver, so they run on any engine.
 */
export interface Seeder {
  /** Diagnostic name of the seeder. */
  readonly name: string

  /**
   * Inserts the records.
   *
   * @param driver - Engine to populate.
   */
  run(driver: PersistenceDriver): Promise<void>
}

/**
 * Creates the local development account.
 *
 * The hash is a placeholder: the API replaces it on first password change, and
 * no secret is ever committed.
 */
export class DevelopmentUserSeeder implements Seeder {
  /** {@inheritDoc Seeder.name} */
  public readonly name = 'development-user'

  /** {@inheritDoc Seeder.run} */
  public async run(driver: PersistenceDriver): Promise<void> {
    const users = driver.collection<{ email: string; [field: string]: unknown }>('users')
    if (await users.findOne({ where: { email: 'dev@example.test' } })) {
      return
    }
    const now = Date.now()
    await users.insert({
      email: 'dev@example.test',
      name: 'Developer',
      password_hash: 'set-on-first-login',
      role: 'owner',
      created_at: now,
      updated_at: now,
    })
  }
}

/**
 * Every seeder, in run order.
 */
export const seeders: readonly Seeder[] = [new DevelopmentUserSeeder()]
