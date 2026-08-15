import type { FileEntry, FileSystemPort } from '@xmled/common'
import type {
  Preferences,
  PreferencesRepository,
  SessionRepository,
  SessionSnapshot,
} from '@xmled/workspace'
import { defaultPreferences } from '@xmled/workspace'
import type { DocumentDto, XmledClient } from '@xmled/sdk'

/**
 * File system port served by the API.
 *
 * The browser has no disk: paths name documents of the signed-in account, and
 * the workspace domain cannot tell the difference.
 */
export class HttpFileSystem implements FileSystemPort {
  private cache: DocumentDto[] = []

  /**
   * Creates the adapter.
   *
   * @param client - API client every call goes through.
   * @param root - Virtual root every path hangs below.
   */
  public constructor(
    private readonly client: XmledClient,
    private readonly root = '/workspace',
  ) {}

  /** {@inheritDoc @xmled/common#FileSystemPort.read} */
  public async read(path: string): Promise<string> {
    const document = await this.client.document(this.identifierOf(path))
    return document.content
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.write} */
  public async write(path: string, contents: string): Promise<void> {
    const id = this.identifierOf(path)
    await this.client.saveDocument(id, { path, title: id, content: contents })
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.list} */
  public async list(path: string): Promise<readonly FileEntry[]> {
    this.cache = await this.client.documents()
    const prefix = path.endsWith('/') ? path : `${path}/`
    const names = new Map<string, boolean>()
    for (const document of this.cache) {
      const full = `${this.root}/${document.path}`
      if (!full.startsWith(prefix)) {
        continue
      }
      const rest = full.slice(prefix.length)
      const slash = rest.indexOf('/')
      names.set(slash === -1 ? rest : rest.slice(0, slash), slash !== -1)
    }
    return [...names.entries()].map(([name, directory]) => ({
      path: `${prefix}${name}`,
      name,
      directory,
    }))
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.exists} */
  public async exists(path: string): Promise<boolean> {
    const id = this.identifierOf(path)
    return this.cache.some((document) => document.id === id)
  }

  /** Maps a virtual path onto a document identifier. */
  private identifierOf(path: string): string {
    return path.replace(`${this.root}/`, '').replace(/\.xml$/i, '')
  }
}

const PREFERENCES_KEY = 'xmled.preferences'
const SESSION_KEY = 'xmled.session'

/**
 * Settings kept in the browser.
 *
 * Phase 2 moves them to the account so they follow the user across machines;
 * the contract will not change when it does.
 */
export class LocalPreferencesRepository implements PreferencesRepository {
  /** {@inheritDoc @xmled/workspace#PreferencesRepository.load} */
  public async load(): Promise<Preferences> {
    return readJson<Preferences>(PREFERENCES_KEY) ?? defaultPreferences
  }

  /** {@inheritDoc @xmled/workspace#PreferencesRepository.save} */
  public async save(preferences: Preferences): Promise<void> {
    window.localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences))
  }
}

/**
 * Return point kept in the browser.
 */
export class LocalSessionRepository implements SessionRepository {
  /** {@inheritDoc @xmled/workspace#SessionRepository.load} */
  public async load(): Promise<SessionSnapshot | null> {
    return readJson<SessionSnapshot>(SESSION_KEY)
  }

  /** {@inheritDoc @xmled/workspace#SessionRepository.save} */
  public async save(snapshot: SessionSnapshot): Promise<void> {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(snapshot))
  }
}

/** Reads and parses a stored value, tolerating anything unreadable. */
function readJson<T>(key: string): T | null {
  const raw = window.localStorage.getItem(key)
  if (!raw) {
    return null
  }
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}
