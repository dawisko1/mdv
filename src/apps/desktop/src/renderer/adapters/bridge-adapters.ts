import type {
  Preferences,
  PreferencesRepository,
  SessionRepository,
  SessionSnapshot,
} from '@mdv/workspace/abstractions'
import type { DesktopBridge } from '../../shared/bridge'

/**
 * Settings repository backed by the preload bridge.
 */
export class BridgePreferencesRepository implements PreferencesRepository {
  /**
   * Creates the adapter.
   *
   * @param bridge - Preload bridge of the window.
   */
  public constructor(private readonly bridge: DesktopBridge) {}

  /** {@inheritDoc @mdv/workspace#PreferencesRepository.load} */
  public load(): Promise<Preferences> {
    return this.bridge.preferences.load()
  }

  /** {@inheritDoc @mdv/workspace#PreferencesRepository.save} */
  public save(preferences: Preferences): Promise<void> {
    return this.bridge.preferences.save(preferences)
  }
}

/**
 * Return point repository backed by the preload bridge.
 */
export class BridgeSessionRepository implements SessionRepository {
  /**
   * Creates the adapter.
   *
   * @param bridge - Preload bridge of the window.
   */
  public constructor(private readonly bridge: DesktopBridge) {}

  /** {@inheritDoc @mdv/workspace#SessionRepository.load} */
  public load(): Promise<SessionSnapshot | null> {
    return this.bridge.session.load()
  }

  /** {@inheritDoc @mdv/workspace#SessionRepository.save} */
  public save(snapshot: SessionSnapshot): Promise<void> {
    return this.bridge.session.save(snapshot)
  }
}
