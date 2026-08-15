import type { Migration } from '../contracts'
import type { Collection, PersistenceDriver } from '../drivers/driver'

const LEDGER = 'migrations'

interface LedgerRow {
  readonly name: string
  readonly batch: number
  readonly [field: string]: unknown
}

/**
 * Runs migrations and records what has already been applied.
 *
 * The runner works against a {@link PersistenceDriver}, so the ledger lives
 * wherever the data does — a table on SQL, a list in memory — and a migration
 * never sees a statement.
 */
export class Migrator {
  /**
   * Creates the migrator.
   *
   * @param driver - Engine the migrations run against.
   * @param migrations - Migrations, in file name order.
   */
  public constructor(
    private readonly driver: PersistenceDriver,
    private readonly migrations: readonly Migration[],
  ) {}

  /**
   * Applies every migration that has not run yet.
   *
   * @returns The names of the applied migrations.
   */
  public async up(): Promise<string[]> {
    await this.ensureLedger()
    const applied = new Set((await this.ledger().find()).map((row) => row.name))
    const pending = this.ordered().filter((migration) => !applied.has(migration.name))
    if (pending.length === 0) {
      return []
    }
    const batch = await this.nextBatch()
    return this.driver.transaction(async () => {
      for (const migration of pending) {
        await migration.up(this.driver.schema)
        await this.ledger().insert({ name: migration.name, batch })
      }
      return pending.map((migration) => migration.name)
    })
  }

  /**
   * Reverts the most recent batch.
   *
   * @returns The names of the reverted migrations.
   */
  public async down(): Promise<string[]> {
    await this.ensureLedger()
    const applied = await this.ledger().find()
    const lastBatch = applied.at(-1)?.batch
    if (lastBatch === undefined) {
      return []
    }
    const names = applied
      .filter((row) => Number(row.batch) === Number(lastBatch))
      .map((row) => row.name)
    const reverted = this.ordered()
      .filter((migration) => names.includes(migration.name))
      .reverse()
    return this.driver.transaction(async () => {
      for (const migration of reverted) {
        await migration.down(this.driver.schema)
        await this.ledger().remove({ name: migration.name })
      }
      return reverted.map((migration) => migration.name)
    })
  }

  /**
   * Lists every migration with its state.
   *
   * @returns One entry per migration, applied or not.
   */
  public async status(): Promise<{ readonly name: string; readonly applied: boolean }[]> {
    await this.ensureLedger()
    const applied = new Set((await this.ledger().find()).map((row) => row.name))
    return this.ordered().map((migration) => ({
      name: migration.name,
      applied: applied.has(migration.name),
    }))
  }

  /** Opens the ledger collection. */
  private ledger(): Collection<LedgerRow> {
    return this.driver.collection<LedgerRow>(LEDGER)
  }

  /** Computes the batch number of the next run. */
  private async nextBatch(): Promise<number> {
    const rows = await this.ledger().find({
      orderBy: { field: 'batch', direction: 'desc' },
      limit: 1,
    })
    return Number(rows[0]?.batch ?? 0) + 1
  }

  /** Sorts the migrations by their timestamped names. */
  private ordered(): Migration[] {
    return [...this.migrations].sort((left, right) => left.name.localeCompare(right.name))
  }

  /** Creates the ledger on first use. */
  private async ensureLedger(): Promise<void> {
    await this.driver.schema.create(LEDGER, (table) => {
      table.id()
      table.string('name').unique()
      table.integer('batch')
    })
  }
}
