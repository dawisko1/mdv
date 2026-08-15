import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { loadEnvironment } from './environment-file'
import { serverPersistenceConfig } from './persistence'
import { apiConfig } from './api'

/** Builds a throwaway directory tree with the given files in it. */
function workspaceWith(files: Readonly<Record<string, string>>): string {
  const root = mkdtempSync(join(tmpdir(), 'xmled-env-'))
  for (const [relative, contents] of Object.entries(files)) {
    const path = join(root, relative)
    mkdirSync(join(path, '..'), { recursive: true })
    writeFileSync(path, contents, 'utf8')
  }
  return root
}

describe('loadEnvironment', () => {
  const saved = { ...process.env }

  afterEach(() => {
    // Restored in place: reassigning `process.env` swaps the object, which is
    // not what a real process ever does.
    for (const key of Object.keys(process.env)) {
      if (!(key in saved)) {
        delete process.env[key]
      }
    }
    Object.assign(process.env, saved)
  })

  it('reads a file at the given directory', () => {
    const root = workspaceWith({ '.env': 'DB_CLIENT=sqlite\n' })
    delete process.env.DB_CLIENT

    const result = loadEnvironment({ cwd: root })

    expect(process.env.DB_CLIENT).toBe('sqlite')
    expect(result.applied).toContain('DB_CLIENT')
  })

  it('finds the file at the solution root from an app directory', () => {
    const root = workspaceWith({
      '.env': 'API_HOST=localhost\n',
      'src/apps/api/package.json': '{}',
    })
    delete process.env.API_HOST

    loadEnvironment({ cwd: join(root, 'src/apps/api') })

    expect(process.env.API_HOST).toBe('localhost')
  })

  it('lets the nearest file win', () => {
    const root = workspaceWith({
      '.env': 'DB_CLIENT=postgres\n',
      'src/apps/api/.env': 'DB_CLIENT=memory\n',
    })
    delete process.env.DB_CLIENT

    loadEnvironment({ cwd: join(root, 'src/apps/api') })

    expect(process.env.DB_CLIENT).toBe('memory')
  })

  it('never overwrites the real environment', () => {
    const root = workspaceWith({ '.env': 'DB_CLIENT=sqlite\n' })
    process.env.DB_CLIENT = 'postgres'

    loadEnvironment({ cwd: root })

    expect(process.env.DB_CLIENT).toBe('postgres')
  })

  it('ignores comments and blank lines, and strips quotes', () => {
    const root = workspaceWith({
      '.env': '# a comment\n\nAPI_HOST="localhost"\nDB_NAME=\'notes\'\n',
    })
    delete process.env.API_HOST
    delete process.env.DB_NAME

    loadEnvironment({ cwd: root })

    expect(process.env.API_HOST).toBe('localhost')
    expect(process.env.DB_NAME).toBe('notes')
  })

  it('reports the files it read', () => {
    const root = workspaceWith({ '.env': 'DB_CLIENT=memory\n' })

    expect(loadEnvironment({ cwd: root }).files.some((file) => file.startsWith(root))).toBe(true)
  })
})

describe('configuration reads the environment on access', () => {
  const saved = { ...process.env }

  afterEach(() => {
    // Restored in place: reassigning `process.env` swaps the object, which is
    // not what a real process ever does.
    for (const key of Object.keys(process.env)) {
      if (!(key in saved)) {
        delete process.env[key]
      }
    }
    Object.assign(process.env, saved)
  })

  /*
   * The regression this guards: configuration used to be computed when its
   * module was first imported, so a value loaded from .env afterwards was
   * ignored and the result depended on import order.
   */
  it('sees a variable set after the module was imported', () => {
    process.env.DB_CLIENT = 'sqlite'
    expect(serverPersistenceConfig.driver).toBe('sqlite')

    process.env.DB_CLIENT = 'memory'
    expect(serverPersistenceConfig.driver).toBe('memory')
  })

  it('applies a value loaded from a file after import', () => {
    const root = workspaceWith({ '.env': 'API_HOST=localhost\nAPI_PORT=4321\n' })
    delete process.env.API_HOST
    delete process.env.API_PORT

    loadEnvironment({ cwd: root })

    expect(apiConfig.host).toBe('localhost')
    expect(apiConfig.port).toBe(4321)
  })

  it('falls back when nothing is set', () => {
    delete process.env.API_HOST
    delete process.env.DB_CLIENT

    expect(apiConfig.host).toBe('0.0.0.0')
    expect(serverPersistenceConfig.driver).toBe('postgres')
  })
})
