import type { StorageBridge } from '@xmled/storage-drivers'
import type { Preferences, SessionSnapshot } from '@xmled/workspace/abstractions'

/**
 * Names of the IPC channels, shared by the main and preload processes.
 */
export const Channels = {
  fileRead: 'fs:read',
  fileWrite: 'fs:write',
  fileList: 'fs:list',
  fileExists: 'fs:exists',
  fileCreateFolder: 'fs:create-folder',
  fileRemove: 'fs:remove',
  fileMove: 'fs:move',
  fileBrowse: 'fs:browse',
  fileMeasure: 'fs:measure',
  fileReadRange: 'fs:read-range',
  fileReplaceRange: 'fs:replace-range',
  preferencesLoad: 'preferences:load',
  preferencesSave: 'preferences:save',
  sessionLoad: 'session:load',
  sessionSave: 'session:save',
  workspaceRoot: 'workspace:root',
  workspacePick: 'workspace:pick',
} as const

/**
 * Surface the preload script exposes on `window.xmled`.
 *
 * It is intentionally the smallest possible API: everything above it lives in
 * the renderer, behind the domain ports.
 */
export interface DesktopBridge {
  /**
   * Storage access, restricted to the opened folder by the main process.
   *
   * The shape is the driver package's own {@link StorageBridge}, so the
   * renderer wraps it in `BridgeStorageDriver` and adds nothing: the operations
   * are the same on both sides of the wire.
   */
  readonly files: StorageBridge
  /** User settings stored in SQLite. */
  readonly preferences: {
    load(): Promise<Preferences>
    save(preferences: Preferences): Promise<void>
  }
  /** Return point stored in SQLite. */
  readonly session: {
    load(): Promise<SessionSnapshot | null>
    save(snapshot: SessionSnapshot): Promise<void>
  }
  /** Workspace the window was opened on. */
  readonly workspace: {
    root(): Promise<string>
    pick(): Promise<string | null>
  }
}

declare global {
  interface Window {
    /** Bridge installed by the preload script. */
    readonly xmled: DesktopBridge
  }
}
