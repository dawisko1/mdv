import {
  AccountRepository,
  DocumentRepository,
  Migrator,
  migrations,
  openDriver,
  standardDriverRegistry,
  type PersistenceDriver,
} from '@xmled/database'
import { serverPersistenceConfig } from '@xmled/app-config'
import type {
  AccountRepository as DomainAccounts,
  DocumentRepository as DomainDocuments,
} from '@xmled/api-domain'
import { AccountRepositoryAdapter } from './repositories/account-repository-adapter'
import { DocumentRepositoryAdapter } from './repositories/document-repository-adapter'

const RETRY_DELAY_MS = 1000

/**
 * Everything the server keeps for persistence.
 */
export interface ServerStorage {
  /** Open driver, closed when the process stops. */
  readonly driver: PersistenceDriver
  /** Account repository bound behind the domain contract. */
  readonly accounts: DomainAccounts
  /** Document repository bound behind the domain contract. */
  readonly documents: DomainDocuments
}

/**
 * Opens the configured engine and brings its schema up to date.
 *
 * The drivers come from `@xmled/database`, which is where reusable
 * infrastructure belongs; the server only names which one it wants, and it
 * takes that from configuration (ADR 017).
 *
 * @param attempts - How many times to wait for the engine before giving up.
 * @returns The driver and the repositories built on it.
 */
export async function openStorage(attempts = 30): Promise<ServerStorage> {
  const driver = await openDriver(
    standardDriverRegistry(),
    serverPersistenceConfig.driver,
    serverPersistenceConfig,
  )
  await waitForEngine(driver, attempts)
  await new Migrator(driver, migrations).up()

  return {
    driver,
    accounts: new AccountRepositoryAdapter(new AccountRepository(driver)),
    documents: new DocumentRepositoryAdapter(new DocumentRepository(driver)),
  }
}

/**
 * Polls the engine until it answers.
 *
 * In a container stack the API usually starts before the database accepts
 * connections, so the first attempt is retried rather than fatal.
 *
 * @param driver - Driver under test.
 * @param attempts - How many times to try before giving up.
 * @throws Error when the engine never answered.
 */
async function waitForEngine(driver: PersistenceDriver, attempts: number): Promise<void> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      await driver.collection('migrations').count()
      return
    } catch (failure) {
      if (attempt === attempts) {
        throw new Error(
          `The ${driver.name} engine did not answer after ${attempts} attempts: ${
            failure instanceof Error ? failure.message : String(failure)
          }`,
        )
      }
      await delay(RETRY_DELAY_MS)
    }
  }
}

/** Waits for a number of milliseconds. */
function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds))
}
