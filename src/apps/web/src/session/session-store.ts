import type { SessionDto } from '@xmled/sdk'

const STORAGE_KEY = 'xmled.session'

/**
 * The signed-in account and its tokens, as the browser keeps them.
 */
export interface StoredSession {
  /** Token sent with every request. */
  readonly accessToken: string
  /** Token used to obtain a new access token. */
  readonly refreshToken: string
  /** Display name of the account. */
  readonly name: string
  /** Login address of the account. */
  readonly email: string
}

/**
 * Where the browser keeps the signed-in session.
 *
 * `sessionStorage`, not `localStorage`: the token dies with the tab, which is
 * the safer default for a credential this app never needs to outlive a visit.
 */
export class SessionStore {
  /**
   * Creates the store.
   *
   * @param storage - Backing storage, the tab's session storage by default.
   */
  public constructor(private readonly storage: Storage = window.sessionStorage) {}

  /**
   * Reads the stored session.
   *
   * @returns The session, or `null` when nobody is signed in.
   */
  public read(): StoredSession | null {
    const raw = this.storage.getItem(STORAGE_KEY)
    if (!raw) {
      return null
    }
    try {
      return JSON.parse(raw) as StoredSession
    } catch {
      this.clear()
      return null
    }
  }

  /**
   * Stores the session an authentication call returned.
   *
   * @param session - What the API answered with.
   */
  public write(session: SessionDto): void {
    const stored: StoredSession = {
      accessToken: session.accessToken,
      refreshToken: session.refreshToken,
      name: session.account.name,
      email: session.account.email,
    }
    this.storage.setItem(STORAGE_KEY, JSON.stringify(stored))
  }

  /**
   * Forgets the session.
   */
  public clear(): void {
    this.storage.removeItem(STORAGE_KEY)
  }
}
