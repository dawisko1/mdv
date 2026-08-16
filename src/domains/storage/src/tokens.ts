import { token } from '@xmled/ioc'
import type { StorageDriver, StorageRootRepository } from './contracts'
import type { StorageFacade } from './facade/storage-facade'

/**
 * Abstractions the storage domain publishes to the container.
 */
export const StorageTokens = {
  /** Facade every consumer goes through. */
  Facade: token<StorageFacade>('storage.facade'),
  /**
   * The system carrying out the intents.
   *
   * This is the binding a host replaces: `node:fs` in the desktop main
   * process, IPC in its renderer, HTTP in a browser, a map in a test. Nothing
   * above it changes.
   */
  Driver: token<StorageDriver>('storage.driver'),
  /** Persistence of the folders the user has opened. */
  Roots: token<StorageRootRepository>('storage.roots'),
} as const
