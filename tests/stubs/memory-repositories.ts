import type {
  Preferences,
  PreferencesRepository,
  SessionRepository,
  SessionSnapshot,
} from '@xmled/workspace'
import { defaultPreferences } from '@xmled/workspace'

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

/**
 * Return point repository backed by a field.
 */
export class MemorySessionRepository implements SessionRepository {
  /** Snapshot currently stored. */
  public stored: SessionSnapshot | null

  /**
   * Creates the repository.
   *
   * @param initial - Snapshot the repository starts with.
   */
  public constructor(initial: SessionSnapshot | null = null) {
    this.stored = initial
  }

  /** {@inheritDoc @xmled/workspace#SessionRepository.load} */
  public async load(): Promise<SessionSnapshot | null> {
    return this.stored
  }

  /** {@inheritDoc @xmled/workspace#SessionRepository.save} */
  public async save(snapshot: SessionSnapshot): Promise<void> {
    this.stored = snapshot
  }
}
