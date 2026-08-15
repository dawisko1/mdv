import { contextBridge, ipcRenderer } from 'electron'
import type { FileEntry } from '@xmled/common'
import type { Preferences, SessionSnapshot } from '@xmled/workspace'
import { Channels, type DesktopBridge } from '../shared/bridge'

/**
 * Bridge handed to the renderer.
 *
 * Context isolation stays on: the renderer never sees `ipcRenderer`, only the
 * four namespaces below.
 */
const bridge: DesktopBridge = {
  files: {
    read: (path: string) => ipcRenderer.invoke(Channels.fileRead, path) as Promise<string>,
    write: (path: string, contents: string) =>
      ipcRenderer.invoke(Channels.fileWrite, path, contents) as Promise<void>,
    list: (path: string) => ipcRenderer.invoke(Channels.fileList, path) as Promise<FileEntry[]>,
    exists: (path: string) => ipcRenderer.invoke(Channels.fileExists, path) as Promise<boolean>,
  },
  preferences: {
    load: () => ipcRenderer.invoke(Channels.preferencesLoad) as Promise<Preferences>,
    save: (preferences: Preferences) =>
      ipcRenderer.invoke(Channels.preferencesSave, preferences) as Promise<void>,
  },
  session: {
    load: () => ipcRenderer.invoke(Channels.sessionLoad) as Promise<SessionSnapshot | null>,
    save: (snapshot: SessionSnapshot) =>
      ipcRenderer.invoke(Channels.sessionSave, snapshot) as Promise<void>,
  },
  workspace: {
    root: () => ipcRenderer.invoke(Channels.workspaceRoot) as Promise<string>,
    pick: () => ipcRenderer.invoke(Channels.workspacePick) as Promise<string | null>,
  },
}

contextBridge.exposeInMainWorld('xmled', bridge)
