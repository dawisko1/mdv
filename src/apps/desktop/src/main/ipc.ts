import { dialog, ipcMain, type BrowserWindow } from 'electron'
import type { FileSystemPort } from '@xmled/common'
import type { Preferences, SessionSnapshot } from '@xmled/workspace'
import { Channels } from '../shared/bridge'
import type { DesktopStorage } from './database'

/**
 * Collaborators the handlers act on.
 */
export interface IpcContext {
  /** File access confined to the workspace. */
  readonly files: FileSystemPort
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
    const window = context.window()
    if (!window) {
      return null
    }
    const result = await dialog.showOpenDialog(window, {
      title: 'Open workspace folder',
      properties: ['openDirectory'],
    })
    const chosen = result.filePaths[0]
    if (!chosen) {
      return null
    }
    context.setWorkspaceRoot(chosen)
    return chosen
  })
}
