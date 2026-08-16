import {
  defaultPreferences,
  type Preferences,
  type PreferencesRepository,
} from '@xmled/workspace/abstractions'

/**
 * Settings repository backed by a field.
 */
export class MemoryPreferencesRepository implements PreferencesRepository {
  /** Settings currently stored. */
  public stored: Preferences

  /**
   * Creates the repository.
   *
   * @param initial - Settings the repository starts with.
   */
  public constructor(initial: Preferences = defaultPreferences) {
    this.stored = initial
  }

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.load} */
  public async load(): Promise<Preferences> {
    return this.stored
  }

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.save} */
  public async save(preferences: Preferences): Promise<void> {
    this.stored = preferences
  }
}
