import { mkdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { app, BrowserWindow, ipcMain, session, shell } from 'electron'
import { appConfig } from '@mdv/app-config'
import { loadEnvironment } from '@mdv/app-config/environment'
import { openStorage, type DesktopStorage } from './database'
import { NodeStorageDriver } from '@mdv/storage-drivers/node'
import { registerIpcHandlers } from './ipc'
import { applyContentSecurityPolicy, isExternalLink } from './security'
import { seedWorkspace } from './workspace-seed'
import { documentArgument, openRequestFor } from './open-request'
import { Channels, type OpenRequest } from '../shared/bridge'

let window: BrowserWindow | null = null
let storage: DesktopStorage | null = null
let workspaceRoot = ''
/** Document the app was started to open, handed to the renderer once. */
let pending: OpenRequest | null = null

/**
 * Creates the application window.
 *
 * The window is the whole of the Electron layer: no product behavior lives
 * here, only the shell that hosts the renderer.
 *
 * @returns The created window.
 */
function createWindow(): BrowserWindow {
  const created = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: appConfig.name,
    backgroundColor: '#17171a',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      // The preload needs nothing but `electron`, so the renderer, which shows
      // HTML rendered from untrusted notes, runs in Chromium's sandbox.
      sandbox: true,
    },
  })

  created.on('ready-to-show', () => created.show())
  created.webContents.setWindowOpenHandler(({ url }) => {
    // Every window a page asks for is refused; a web or mail link is opened by
    // the system instead, and anything else (file://, a network share, another
    // program's scheme) is dropped.
    if (isExternalLink(url)) {
      void shell.openExternal(url)
    }
    return { action: 'deny' }
  })
  // The window shows the app and nothing else: a link that tries to replace it
  // goes nowhere. Reloading the same page (the dev server does) is still fine.
  created.webContents.on('will-navigate', (event, url) => {
    if (url !== created.webContents.getURL()) {
      event.preventDefault()
    }
  })

  const devServer = process.env.ELECTRON_RENDERER_URL
  if (devServer) {
    forwardRendererConsole(created)
    void created.loadURL(devServer)
  } else {
    void created.loadFile(join(__dirname, '../renderer/index.html'))
  }
  return created
}

/**
 * Prints renderer warnings and errors in the terminal running the dev server.
 *
 * Without this, a failure inside the renderer is only visible in the developer
 * tools, which is easy to miss while working from the console.
 *
 * @param target - Window whose renderer is watched.
 */
function forwardRendererConsole(target: BrowserWindow): void {
  target.webContents.on('console-message', (_event, level, message, line, source) => {
    if (level >= 2) {
      console.warn(`[renderer] ${message} (${source}:${line})`)
    }
  })
  target.webContents.on('render-process-gone', (_event, details) => {
    console.error(`[renderer] process gone: ${details.reason}`)
  })
}

/**
 * Resolves the workspace folder: the one open when the app last closed, or the
 * default one, created and seeded on the first run.
 *
 * @param opened - Storage holding the previous session.
 * @returns Absolute path of the workspace.
 */
async function resolveWorkspaceRoot(opened: DesktopStorage): Promise<string> {
  const last = await lastWorkspace(opened)
  if (last) {
    return last
  }
  const fallback = join(app.getPath('documents'), 'mdv-workspace')
  await mkdir(fallback, { recursive: true })
  await seedWorkspace(fallback)
  return fallback
}

/**
 * Reads the folder of the previous session, when it is still there.
 *
 * A folder deleted or on a drive that is not connected is skipped rather than
 * opened empty, which would look as though its notes were gone.
 *
 * @param opened - Storage holding the previous session.
 * @returns The folder, or `null` when there is none to go back to.
 */
async function lastWorkspace(opened: DesktopStorage): Promise<string | null> {
  const root = (await opened.sessions.load())?.root
  if (!root) {
    return null
  }
  try {
    return (await stat(root)).isDirectory() ? root : null
  } catch {
    return null
  }
}

// Without this the user data directory is derived from the scoped package
// name, which nests it under a "@mdv" folder in development only.
app.setName(appConfig.name)

// One window: a second launch — double-clicking another `.md` — hands its file
// to the running app and quits, instead of opening a second workbench over the
// same SQLite file.
const firstInstance = app.requestSingleInstanceLock()
if (!firstInstance) {
  app.quit()
}

app.on('second-instance', (_event, argv) => {
  const file = documentArgument(argv)
  if (file) {
    const request = openRequestFor(file, workspaceRoot)
    workspaceRoot = request.root
    window?.webContents.send(Channels.documentOpen, request)
  }
  if (window) {
    if (window.isMinimized()) {
      window.restore()
    }
    window.focus()
  }
})

void app.whenReady().then(async () => {
  // `quit` does not stop this: a second launch must not open the database or a
  // window before it is gone.
  if (!firstInstance) {
    return
  }
  // Configuration is read on access, so loading the files here is enough for
  // every later read — including the ones inside openStorage.
  loadEnvironment({ cwd: app.getAppPath() })
  applyContentSecurityPolicy(session.defaultSession, Boolean(process.env.ELECTRON_RENDERER_URL))
  storage = await openStorage(app.getPath('userData'))
  workspaceRoot = await resolveWorkspaceRoot(storage)
  const started = documentArgument(process.argv)
  if (started) {
    // Opened on a document: its folder is the workspace, so its links resolve.
    const request = openRequestFor(started, '')
    pending = request
    workspaceRoot = request.root
  }
  ipcMain.handle(Channels.documentPending, () => {
    const request = pending
    pending = null
    return request
  })

  registerIpcHandlers({
    // The root is read on every access, so confinement follows the user when
    // they open a different folder.
    files: new NodeStorageDriver({ root: () => workspaceRoot }),
    storage,
    workspaceRoot: () => workspaceRoot,
    setWorkspaceRoot: (root) => {
      workspaceRoot = root
    },
    window: () => window,
  })

  window = createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      window = createWindow()
    }
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

app.on('before-quit', () => {
  void storage?.driver.close()
})
