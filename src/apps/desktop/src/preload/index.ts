import { contextBridge, ipcRenderer } from 'electron'
import type { NodeKind, StorageNode } from '@mdv/storage/abstractions'
import type { Preferences, SessionSnapshot } from '@mdv/workspace/abstractions'
import { Channels, type DesktopBridge, type OpenRequest } from '../shared/bridge'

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
    list: (path: string) => ipcRenderer.invoke(Channels.fileList, path) as Promise<StorageNode[]>,
    exists: (path: string) => ipcRenderer.invoke(Channels.fileExists, path) as Promise<boolean>,
    createFolder: (path: string) =>
      ipcRenderer.invoke(Channels.fileCreateFolder, path) as Promise<void>,
    remove: (path: string, kind: NodeKind, recursive: boolean) =>
      ipcRenderer.invoke(Channels.fileRemove, path, kind, recursive) as Promise<void>,
    move: (from: string, to: string) =>
      ipcRenderer.invoke(Channels.fileMove, from, to) as Promise<void>,
    browse: () => ipcRenderer.invoke(Channels.fileBrowse) as Promise<string | null>,
    measure: (path: string) => ipcRenderer.invoke(Channels.fileMeasure, path) as Promise<number>,
    readRange: (path: string, start: number, end: number) =>
      ipcRenderer.invoke(Channels.fileReadRange, path, start, end) as Promise<string>,
    replaceRange: (path: string, start: number, end: number, text: string) =>
      ipcRenderer.invoke(Channels.fileReplaceRange, path, start, end, text) as Promise<void>,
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
  documents: {
    pending: () => ipcRenderer.invoke(Channels.documentPending) as Promise<OpenRequest | null>,
    onOpen: (listener: (request: OpenRequest) => void) => {
      const handler = (_event: unknown, request: OpenRequest): void => listener(request)
      ipcRenderer.on(Channels.documentOpen, handler)
      return () => {
        ipcRenderer.removeListener(Channels.documentOpen, handler)
      }
    },
  },
}

contextBridge.exposeInMainWorld('mdv', bridge)
