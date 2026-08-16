import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { app, BrowserWindow, session, shell } from 'electron'
import { appConfig } from '@xmled/app-config'
import { loadEnvironment } from '@xmled/app-config/environment'
import { openStorage, type DesktopStorage } from './database'
import { NodeStorageDriver } from '@xmled/storage-drivers/node'
import { registerIpcHandlers } from './ipc'
import { applyContentSecurityPolicy } from './security'
import { seedWorkspace } from './workspace-seed'

let window: BrowserWindow | null = null
let storage: DesktopStorage | null = null
let workspaceRoot = ''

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
      sandbox: false,
    },
  })

  created.on('ready-to-show', () => created.show())
  created.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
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
 * Resolves the workspace folder, creating the default one on the first run.
 *
 * @returns Absolute path of the workspace.
 */
async function resolveWorkspaceRoot(): Promise<string> {
  const fallback = join(app.getPath('documents'), 'xmled-workspace')
  await mkdir(fallback, { recursive: true })
  await seedWorkspace(fallback)
  return fallback
}

// Without this the user data directory is derived from the scoped package
// name, which nests it under a "@xmled" folder in development only.
app.setName(appConfig.name)

void app.whenReady().then(async () => {
  // Configuration is read on access, so loading the files here is enough for
  // every later read — including the ones inside openStorage.
  loadEnvironment({ cwd: app.getAppPath() })
  applyContentSecurityPolicy(session.defaultSession, Boolean(process.env.ELECTRON_RENDERER_URL))
  workspaceRoot = await resolveWorkspaceRoot()
  storage = await openStorage(app.getPath('userData'))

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
