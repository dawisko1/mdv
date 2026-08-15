import type { FileEntry } from '@xmled/common'
import type { Preferences, SessionSnapshot } from '@xmled/workspace'

/**
 * Names of the IPC channels, shared by the main and preload processes.
 */
export const Channels = {
  fileRead: 'fs:read',
  fileWrite: 'fs:write',
  fileList: 'fs:list',
  fileExists: 'fs:exists',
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
  /** File access, restricted to the workspace root by the main process. */
  readonly files: {
    read(path: string): Promise<string>
    write(path: string, contents: string): Promise<void>
    list(path: string): Promise<FileEntry[]>
    exists(path: string): Promise<boolean>
  }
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
