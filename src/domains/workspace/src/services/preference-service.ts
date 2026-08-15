import type { PreferencesRepository } from '../contracts'
import { defaultPreferences, type Preferences } from '../model'

/**
 * Reads and writes the user settings through their repository.
 */
export class PreferenceService {
  /**
   * Creates the service.
   *
   * @param repository - Storage of the settings.
   */
  public constructor(private readonly repository: PreferencesRepository) {}

  /**
   * Loads the settings, falling back to the defaults.
   *
   * @returns The stored settings merged over the defaults.
   */
  public async load(): Promise<Preferences> {
    const stored = await this.repository.load()
    return { ...defaultPreferences, ...stored }
  }

  /**
   * Applies a patch and stores the result.
   *
   * @param current - Settings currently in force.
   * @param patch - Fields to replace.
   * @returns The merged settings.
   */
  public async apply(current: Preferences, patch: Partial<Preferences>): Promise<Preferences> {
    const next = { ...current, ...patch }
    await this.repository.save(next)
    return next
  }
}
