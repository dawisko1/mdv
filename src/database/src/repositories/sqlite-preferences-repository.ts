import { defaultPreferences, type Preferences, type PreferencesRepository } from '@xmled/workspace'
import type { PreferenceRow } from '../../entities'
import type { DatabaseConnection } from '../contracts'

const SCOPE = 'local'

/**
 * User settings stored one row per key.
 *
 * A row-per-key layout keeps a settings file from going stale when the shape
 * of {@link @xmled/workspace#Preferences} changes between versions.
 */
export class SqlitePreferencesRepository implements PreferencesRepository {
  /**
   * Creates the repository.
   *
   * @param connection - Database the settings live in.
   * @param clock - Source of the update timestamp.
   */
  public constructor(
    private readonly connection: DatabaseConnection,
    private readonly clock: { now(): number } = Date,
  ) {}

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.load} */
  public async load(): Promise<Preferences> {
    const rows = await this.connection.query<PreferenceRow>(
      'SELECT id, scope, key, value, updated_at FROM preferences WHERE scope = ?',
      [SCOPE],
    )
    const stored: Record<string, unknown> = {}
    for (const row of rows) {
      stored[row.key] = parse(row.value)
    }
    return { ...defaultPreferences, ...(stored as Partial<Preferences>) }
  }

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.save} */
  public async save(preferences: Preferences): Promise<void> {
    const now = this.clock.now()
    await this.connection.transaction(async () => {
      for (const [key, value] of Object.entries(preferences)) {
        await this.connection.execute(
          `INSERT INTO preferences (scope, key, value, updated_at) VALUES (?, ?, ?, ?)
           ON CONFLICT(scope, key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
          [SCOPE, key, JSON.stringify(value), now],
        )
      }
    })
  }
}

/** Reads a JSON column, tolerating a value written by an older version. */
function parse(value: string): unknown {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value
  }
}
