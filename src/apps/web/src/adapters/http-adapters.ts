import type {
  Preferences,
  PreferencesRepository,
  SessionRepository,
  SessionSnapshot,
} from '@xmled/workspace/abstractions'
import { defaultPreferences } from '@xmled/workspace/abstractions'

const PREFERENCES_KEY = 'xmled.preferences'
const SESSION_KEY = 'xmled.session'

/**
 * Settings kept in the browser.
 *
 * Phase 2 moves them to the account so they follow the user across machines;
 * the contract will not change when it does.
 */
export class LocalPreferencesRepository implements PreferencesRepository {
  /** {@inheritDoc @xmled/workspace#PreferencesRepository.load} */
  public async load(): Promise<Preferences> {
    return readJson<Preferences>(PREFERENCES_KEY) ?? defaultPreferences
  }

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.save} */
  public async save(preferences: Preferences): Promise<void> {
    window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences))
  }
}

/**
 * Return point kept in the browser.
 */
export class LocalSessionRepository implements SessionRepository {
  /** {@inheritDoc @xmled/workspace#SessionRepository.load} */
  public async load(): Promise<SessionSnapshot | null> {
    return readJson<SessionSnapshot>(SESSION_KEY)
  }

  /** {@inheritDoc @xmled/workspace#SessionRepository.save} */
  public async save(snapshot: SessionSnapshot): Promise<void> {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(snapshot))
  }
}

/** Reads and parses a stored value, tolerating anything unreadable. */
function readJson<T>(key: string): T | null {
  const raw = window.localStorage.getItem(key)
  if (!raw) {
    return null
  }
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}
