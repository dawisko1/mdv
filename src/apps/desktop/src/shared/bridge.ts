import type { StorageBridge } from '@mdv/storage-drivers'
import type { Preferences, SessionSnapshot } from '@mdv/workspace/abstractions'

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
  documentPending: 'document:pending',
  documentOpen: 'document:open',
} as const

/**
 * A document the operating system asked the app to open.
 */
export interface OpenRequest {
  /** Absolute path of the document, forward slashes. */
  readonly path: string
  /** Workspace it is opened in: the folder holding it, unless already inside the open one. */
  readonly root: string
}

/**
 * Surface the preload script exposes on `window.mdv`.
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
  /** Documents opened from outside: a double-clicked `.md`, or "Open with". */
  readonly documents: {
    /** The document the app was started to open, once; `null` when none. */
    pending(): Promise<OpenRequest | null>
    /**
     * Listens for documents opened while the app is already running.
     *
     * @returns A function that stops listening.
     */
    onOpen(listener: (request: OpenRequest) => void): () => void
  }
}

declare global {
  interface Window {
    /** Bridge installed by the preload script. */
    readonly mdv: DesktopBridge
  }
}
