import type { UserRow } from '../../entities'
import type { DatabaseConnection } from '../contracts'

/**
 * Account as the API domain knows it, without the password hash.
 */
export interface AccountRecord {
  /** Primary key. */
  readonly id: number
  /** Login address. */
  readonly email: string
  /** Display name. */
  readonly name: string
  /** Role governing what the account may do. */
  readonly role: string
}

/**
 * Account together with its stored credential, used during sign-in only.
 */
export interface AccountCredentials extends AccountRecord {
  /** Hash of the password. */
  readonly passwordHash: string
}

/**
 * Accounts stored in SQL.
 *
 * The statements use only syntax both servers accept, so the same repository
 * runs on SQLite and on PostgreSQL; the connection translates placeholders.
 */
export class SqlAccountRepository {
  /**
   * Creates the repository.
   *
   * @param connection - Database the accounts live in.
   * @param clock - Source of the creation timestamp.
   */
  public constructor(
    private readonly connection: DatabaseConnection,
    private readonly clock: { now(): number } = Date,
  ) {}

  /**
   * Finds an account by its login address.
   *
   * @param email - Login address to look up, in any case.
   * @returns The account with its credential, or `null` when unknown.
   */
  public async findByEmail(email: string): Promise<AccountCredentials | null> {
    const rows = await this.connection.query<UserRow>('SELECT * FROM users WHERE email = ?', [
      email.toLowerCase(),
    ])
    const row = rows[0]
    return row ? toCredentials(row) : null
  }

  /**
   * Finds an account by its identifier.
   *
   * @param id - Primary key to look up.
   * @returns The account, or `null` when unknown.
   */
  public async findById(id: number): Promise<AccountRecord | null> {
    const rows = await this.connection.query<UserRow>('SELECT * FROM users WHERE id = ?', [id])
    const row = rows[0]
    return row ? toRecord(row) : null
  }

  /**
   * Stores a new account.
   *
   * @param input - Account fields, password already hashed.
   * @returns The stored account.
   * @throws Error when the row cannot be read back after insertion.
   */
  public async create(input: {
    readonly email: string
    readonly name: string
    readonly passwordHash: string
    readonly role?: string
  }): Promise<AccountRecord> {
    const now = this.clock.now()
    await this.connection.execute(
      `INSERT INTO users (email, name, password_hash, role, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [input.email.toLowerCase(), input.name, input.passwordHash, input.role ?? 'editor', now, now],
    )
    const created = await this.findByEmail(input.email)
    if (!created) {
      throw new Error(`Account ${input.email} was not persisted`)
    }
    return toRecord(created)
  }
}

/** Maps a row onto the account the API exposes. */
function toRecord(row: UserRow | AccountCredentials): AccountRecord {
  return { id: Number(row.id), email: row.email, name: row.name, role: row.role }
}

/** Maps a row onto the account plus its credential. */
function toCredentials(row: UserRow): AccountCredentials {
  return { ...toRecord(row), passwordHash: row.password_hash }
}
