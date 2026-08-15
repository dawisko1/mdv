import type { DatabaseConnection, Migration } from '../contracts'
import { SchemaBuilder } from '../schema/schema-builder'

const LEDGER = 'migrations'

interface LedgerRow {
  readonly name: string
  readonly batch: number
}

/**
 * Runs migrations and records what has already been applied.
 */
export class Migrator {
  private readonly schema: SchemaBuilder

  /**
   * Creates the migrator.
   *
   * @param connection - Connection the migrations run on.
   * @param migrations - Migrations, in file name order.
   */
  public constructor(
    private readonly connection: DatabaseConnection,
    private readonly migrations: readonly Migration[],
  ) {
    this.schema = new SchemaBuilder(connection)
  }

  /**
   * Applies every migration that has not run yet.
   *
   * @returns The names of the applied migrations.
   */
  public async up(): Promise<string[]> {
    await this.ensureLedger()
    const applied = new Set((await this.applied()).map((row) => row.name))
    const pending = this.ordered().filter((migration) => !applied.has(migration.name))
    if (pending.length === 0) {
      return []
    }
    const batch = await this.nextBatch()
    return this.connection.transaction(async () => {
      for (const migration of pending) {
        await migration.up(this.schema)
        await this.connection.execute(`INSERT INTO ${LEDGER} (name, batch) VALUES (?, ?)`, [
          migration.name,
          batch,
        ])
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
    const applied = await this.applied()
    const lastBatch = applied.at(-1)?.batch
    if (lastBatch === undefined) {
      return []
    }
    const names = applied.filter((row) => row.batch === lastBatch).map((row) => row.name)
    const reverted = this.ordered()
      .filter((migration) => names.includes(migration.name))
      .reverse()
    return this.connection.transaction(async () => {
      for (const migration of reverted) {
        await migration.down(this.schema)
        await this.connection.execute(`DELETE FROM ${LEDGER} WHERE name = ?`, [migration.name])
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
    const applied = new Set((await this.applied()).map((row) => row.name))
    return this.ordered().map((migration) => ({
      name: migration.name,
      applied: applied.has(migration.name),
    }))
  }

  /** Reads the ledger, oldest first. */
  private async applied(): Promise<LedgerRow[]> {
    return this.connection.query<LedgerRow>(`SELECT name, batch FROM ${LEDGER} ORDER BY id ASC`)
  }

  /** Computes the batch number of the next run. */
  private async nextBatch(): Promise<number> {
    const rows = await this.connection.query<{ batch: number | null }>(
      `SELECT MAX(batch) as batch FROM ${LEDGER}`,
    )
    return Number(rows[0]?.batch ?? 0) + 1
  }

  /** Sorts the migrations by their timestamped names. */
  private ordered(): Migration[] {
    return [...this.migrations].sort((left, right) => left.name.localeCompare(right.name))
  }

  /** Creates the ledger table on first use. */
  private async ensureLedger(): Promise<void> {
    await this.schema.create(LEDGER, (table) => {
      table.id()
      table.string('name').unique()
      table.integer('batch')
    })
  }
}
