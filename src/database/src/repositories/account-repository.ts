import type { UserRow } from '../../entities/user'
import type { Collection, PersistenceDriver } from '../drivers/driver'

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
 * Accounts, stored through whatever driver the host bound.
 *
 * The repository maps between the domain's account and the stored record. It
 * names no engine and writes no statement, so the same class serves
 * PostgreSQL, SQLite and the in-memory driver (ADR 017).
 */
export class AccountRepository {
  private readonly accounts: Collection<UserRow & Record<string, unknown>>

  /**
   * Creates the repository.
   *
   * @param driver - Engine the records live in.
   * @param clock - Source of the creation timestamp.
   */
  public constructor(
    driver: PersistenceDriver,
    private readonly clock: { now(): number } = Date,
  ) {
    this.accounts = driver.collection<UserRow & Record<string, unknown>>('users')
  }

  /**
   * Finds an account by its login address.
   *
   * @param email - Login address to look up, in any case.
   * @returns The account with its credential, or `null` when unknown.
   */
  public async findByEmail(email: string): Promise<AccountCredentials | null> {
    const row = await this.accounts.findOne({ where: { email: email.toLowerCase() } })
    return row ? toCredentials(row) : null
  }

  /**
   * Finds an account by its identifier.
   *
   * @param id - Primary key to look up.
   * @returns The account, or `null` when unknown.
   */
  public async findById(id: number): Promise<AccountRecord | null> {
    const row = await this.accounts.findOne({ where: { id } })
    return row ? toRecord(row) : null
  }

  /**
   * Stores a new account.
   *
   * @param input - Account fields, password already hashed.
   * @returns The stored account.
   * @throws Error when the record cannot be read back after insertion.
   */
  public async create(input: {
    readonly email: string
    readonly name: string
    readonly passwordHash: string
    readonly role?: string
  }): Promise<AccountRecord> {
    const now = this.clock.now()
    const email = input.email.toLowerCase()
    if (await this.accounts.findOne({ where: { email } })) {
      throw new Error(`Account ${email} already exists`)
    }
    await this.accounts.insert({
      email,
      name: input.name,
      password_hash: input.passwordHash,
      role: input.role ?? 'editor',
      created_at: now,
      updated_at: now,
    })
    const created = await this.findByEmail(email)
    if (!created) {
      throw new Error(`Account ${email} was not persisted`)
    }
    return toRecord(created as unknown as UserRow)
  }
}

/** Maps a stored record onto the account the API exposes. */
function toRecord(row: UserRow | AccountCredentials): AccountRecord {
  return { id: Number(row.id), email: row.email, name: row.name, role: row.role }
}

/** Maps a stored record onto the account plus its credential. */
function toCredentials(row: UserRow): AccountCredentials {
  return { ...toRecord(row), passwordHash: row.password_hash }
}
