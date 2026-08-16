import type { ClockPort, LoggerPort } from '@xmled/common'
import { FixedTimeSource, MemoryLogDriver } from '@xmled/observability'
import { MemoryStorageDriver } from '@xmled/storage-drivers'
import type { StorageDriver } from '@xmled/storage/abstractions'
import type {
  PreferencesRepository,
  Preferences,
  SessionRepository,
} from '@xmled/workspace/abstractions'
import { FixedClock } from './fixed-clock'
import { MemoryLogger } from './memory-logger'
import { MemoryPreferencesRepository } from './memory-preferences-repository'
import { MemorySessionRepository } from './memory-session-repository'
import { sampleWorkspace, sampleWorkspaceRoot } from './sample-workspace'

/**
 * A complete set of host boundaries, all held in memory.
 *
 * The shape matches the bindings `createApplicationContainer` expects, so a
 * browser host can build the real container without a database or a disk.
 */
export interface InMemoryRuntime {
  /** Absolute path of the workspace. */
  readonly workspaceRoot: string
  /**
   * The system holding the files, all of it in memory.
   *
   * There is deliberately one of these and not two: a runtime that handed out
   * a second, independent store would let a test write through the product and
   * read back the version it started with, and agree with itself while doing
   * it.
   */
  readonly storage: StorageDriver
  /** Storage of the user settings. */
  readonly preferences: PreferencesRepository
  /** Storage of the return point. */
  readonly sessions: SessionRepository
  /** Wall clock. */
  readonly clock: ClockPort
  /** Logger that keeps its lines. */
  readonly logger: LoggerPort
  /** Observability driver that keeps records instead of printing them. */
  readonly logDriver: MemoryLogDriver
  /** Clocks a test controls. */
  readonly time: FixedTimeSource
  /** The same storage, typed concretely so a caller can inspect it. */
  readonly files: MemoryStorageDriver
}

/**
 * Settings of {@link createInMemoryRuntime}.
 */
export interface InMemoryRuntimeOptions {
  /** Documents to start with, keyed by absolute path. */
  readonly documents?: Readonly<Record<string, string>>
  /** Absolute path the documents hang below. */
  readonly workspaceRoot?: string
  /** Settings the workspace starts with. */
  readonly preferences?: Preferences
}

/**
 * Builds every boundary a host needs, in memory.
 *
 * This is the one call a browser host makes to get a runnable product: pass
 * the result to `createApplicationContainer` and the whole workbench comes up
 * with no disk, no database and no IPC.
 *
 * @param options - Documents, root and settings to start from.
 * @returns The boundaries, plus the concrete file system for inspection.
 */
export function createInMemoryRuntime(options: InMemoryRuntimeOptions = {}): InMemoryRuntime {
  const files = new MemoryStorageDriver(options.documents ?? sampleWorkspace)
  return {
    workspaceRoot: options.workspaceRoot ?? sampleWorkspaceRoot,
    storage: files,
    files,
    preferences: options.preferences
      ? new MemoryPreferencesRepository(options.preferences)
      : new MemoryPreferencesRepository(),
    sessions: new MemorySessionRepository(),
    clock: new FixedClock(),
    logger: new MemoryLogger(),
    logDriver: new MemoryLogDriver(),
    time: new FixedTimeSource(),
  }
}
