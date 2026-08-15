import type { FileEntry, FileSystemPort } from '@xmled/common'
import type {
  Preferences,
  PreferencesRepository,
  SessionRepository,
  SessionSnapshot,
} from '@xmled/workspace'
import type { DesktopBridge } from '../../shared/bridge'

/**
 * File system port backed by the preload bridge.
 */
export class BridgeFileSystem implements FileSystemPort {
  /**
   * Creates the adapter.
   *
   * @param bridge - Preload bridge of the window.
   */
  public constructor(private readonly bridge: DesktopBridge) {}

  /** {@inheritDoc @xmled/common#FileSystemPort.read} */
  public read(path: string): Promise<string> {
    return this.bridge.files.read(path)
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.write} */
  public write(path: string, contents: string): Promise<void> {
    return this.bridge.files.write(path, contents)
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.list} */
  public list(path: string): Promise<readonly FileEntry[]> {
    return this.bridge.files.list(path)
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.exists} */
  public exists(path: string): Promise<boolean> {
    return this.bridge.files.exists(path)
  }
}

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

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.load} */
  public load(): Promise<Preferences> {
    return this.bridge.preferences.load()
  }

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.save} */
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

  /** {@inheritDoc @xmled/workspace#SessionRepository.load} */
  public load(): Promise<SessionSnapshot | null> {
    return this.bridge.session.load()
  }

  /** {@inheritDoc @xmled/workspace#SessionRepository.save} */
  public save(snapshot: SessionSnapshot): Promise<void> {
    return this.bridge.session.save(snapshot)
  }
}
