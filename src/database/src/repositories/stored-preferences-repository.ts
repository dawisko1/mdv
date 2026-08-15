import { defaultPreferences, type Preferences, type PreferencesRepository } from '@xmled/workspace'
import type { PreferenceRow } from '../../entities/preference'
import type { Collection, PersistenceDriver } from '../drivers/driver'

const SCOPE = 'local'

/**
 * User settings, one record per key.
 *
 * A record-per-key layout keeps stored settings valid when the shape of
 * {@link @xmled/workspace#Preferences} changes between versions, and the
 * repository works through the driver, so the desktop's SQLite and a future
 * server-side store are the same code.
 */
export class StoredPreferencesRepository implements PreferencesRepository {
  private readonly preferences: Collection<PreferenceRow & Record<string, unknown>>

  /**
   * Creates the repository.
   *
   * @param driver - Engine the settings live in.
   * @param clock - Source of the update timestamp.
   */
  public constructor(
    driver: PersistenceDriver,
    private readonly clock: { now(): number } = Date,
  ) {
    this.preferences = driver.collection<PreferenceRow & Record<string, unknown>>('preferences')
  }

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.load} */
  public async load(): Promise<Preferences> {
    const rows = await this.preferences.find({ where: { scope: SCOPE } })
    const stored: Record<string, unknown> = {}
    for (const row of rows) {
      stored[row.key] = parse(row.value)
    }
    return { ...defaultPreferences, ...(stored as Partial<Preferences>) }
  }

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.save} */
  public async save(preferences: Preferences): Promise<void> {
    const now = this.clock.now()
    for (const [key, value] of Object.entries(preferences)) {
      await this.preferences.upsert(
        { scope: SCOPE, key, value: JSON.stringify(value), updated_at: now },
        ['scope', 'key'],
      )
    }
  }
}

/** Reads a stored value, tolerating one written by an older version. */
function parse(value: string): unknown {
  try {
    return JSON.parse(value) as unknown
  } catch {
    return value
  }
}
