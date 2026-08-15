import type { Account, AccountRepository, AccountRole, AccountWithSecret } from '@xmled/api-domain'
import type { SqlAccountRepository } from '@xmled/database'

/**
 * Adapts the SQL account repository to the contract of the API domain.
 *
 * The database package knows rows, the domain knows accounts; this adapter is
 * the only place that knows both, which is what lets either side change alone.
 */
export class SqlAccountRepositoryAdapter implements AccountRepository {
  /**
   * Creates the adapter.
   *
   * @param accounts - SQL repository the calls are forwarded to.
   */
  public constructor(private readonly accounts: SqlAccountRepository) {}

  /** {@inheritDoc @xmled/api-domain#AccountRepository.findByEmail} */
  public async findByEmail(email: string): Promise<AccountWithSecret | null> {
    const found = await this.accounts.findByEmail(email)
    return found ? { ...found, role: found.role as AccountRole } : null
  }

  /** {@inheritDoc @xmled/api-domain#AccountRepository.findById} */
  public async findById(id: number): Promise<Account | null> {
    const found = await this.accounts.findById(id)
    return found ? { ...found, role: found.role as AccountRole } : null
  }

  /** {@inheritDoc @xmled/api-domain#AccountRepository.create} */
  public async create(input: {
    readonly email: string
    readonly name: string
    readonly passwordHash: string
    readonly role: AccountRole
  }): Promise<Account> {
    const created = await this.accounts.create(input)
    return { ...created, role: created.role as AccountRole }
  }
}
