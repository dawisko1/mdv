import { dialog, ipcMain, type BrowserWindow } from 'electron'
import type { NodeKind, StorageDriver } from '@xmled/storage/abstractions'
import type { Preferences, SessionSnapshot } from '@xmled/workspace/abstractions'
import { Channels } from '../shared/bridge'
import type { DesktopStorage } from './database'

/**
 * Collaborators the handlers act on.
 */
export interface IpcContext {
  /** The real file system, confined to the opened folder. */
  readonly files: StorageDriver
  /** Local persistence. */
  readonly storage: DesktopStorage
  /** Workspace the window was opened on. */
  readonly workspaceRoot: () => string
  /** Replaces the workspace, returning the chosen path. */
  readonly setWorkspaceRoot: (root: string) => void
  /** Window the folder picker is attached to. */
  readonly window: () => BrowserWindow | null
}

/**
 * Registers every channel the preload bridge exposes.
 *
 * @param context - Collaborators the handlers act on.
 */
export function registerIpcHandlers(context: IpcContext): void {
  ipcMain.handle(Channels.fileRead, (_event, path: string) => context.files.read(path))
  ipcMain.handle(Channels.fileWrite, (_event, path: string, contents: string) =>
    context.files.write(path, contents),
  )
  ipcMain.handle(Channels.fileList, (_event, path: string) => context.files.list(path))
  ipcMain.handle(Channels.fileExists, (_event, path: string) => context.files.exists(path))
  ipcMain.handle(Channels.fileCreateFolder, (_event, path: string) =>
    context.files.createFolder(path),
  )
  ipcMain.handle(Channels.fileRemove, (_event, path: string, kind: NodeKind, recursive: boolean) =>
    context.files.remove(path, kind, recursive),
  )
  ipcMain.handle(Channels.fileMove, (_event, from: string, to: string) =>
    context.files.move(from, to),
  )
  ipcMain.handle(Channels.fileBrowse, async () => {
    const chosen = await pickFolder(context, 'Open folder')
    if (chosen) {
      // The driver confines every access to the current root, so the root has
      // to follow the user here: without this, the folder they just chose is
      // outside the boundary and every operation in it is refused.
      context.setWorkspaceRoot(chosen)
    }
    return chosen
  })

  // The three that make a document larger than memory openable: measuring it
  // without reading it, reading a window of it, and saving an edit as the bytes
  // that changed rather than the whole file (ADR 034).
  ipcMain.handle(Channels.fileMeasure, (_event, path: string) => context.files.measure?.(path) ?? 0)
  ipcMain.handle(
    Channels.fileReadRange,
    (_event, path: string, start: number, end: number) =>
      context.files.readRange?.(path, start, end) ?? '',
  )
  ipcMain.handle(
    Channels.fileReplaceRange,
    (_event, path: string, start: number, end: number, text: string) =>
      context.files.replaceRange?.(path, start, end, text) ?? undefined,
  )

  ipcMain.handle(Channels.preferencesLoad, () => context.storage.preferences.load())
  ipcMain.handle(Channels.preferencesSave, (_event, preferences: Preferences) =>
    context.storage.preferences.save(preferences),
  )

  ipcMain.handle(Channels.sessionLoad, () => context.storage.sessions.load())
  ipcMain.handle(Channels.sessionSave, (_event, snapshot: SessionSnapshot) =>
    context.storage.sessions.save(snapshot),
  )

  ipcMain.handle(Channels.workspaceRoot, () => context.workspaceRoot())
  ipcMain.handle(Channels.workspacePick, async () => {
    const chosen = await pickFolder(context, 'Open workspace folder')
    if (chosen) {
      context.setWorkspaceRoot(chosen)
    }
    return chosen
  })
}

/**
 * Shows the folder picker.
 *
 * The dialog is the one part of "open a folder" that only the shell can do,
 * which is why the storage domain asks a driver for it instead of owning it.
 *
 * @param context - Collaborators the handlers act on.
 * @param title - Title of the dialog.
 * @returns The chosen folder, or `null` when the user cancelled.
 */
async function pickFolder(context: IpcContext, title: string): Promise<string | null> {
  const window = context.window()
  if (!window) {
    return null
  }
  const result = await dialog.showOpenDialog(window, { title, properties: ['openDirectory'] })
  return result.filePaths[0] ?? null
}
