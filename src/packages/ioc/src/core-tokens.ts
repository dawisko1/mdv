import type { ClockPort, FileSystemPort, LoggerPort, WorkspaceRootPort } from '@xmled/common'
import { token } from './token'

/**
 * Tokens of the boundaries every runtime must supply.
 *
 * They live in the IoC package so that domains can depend on the abstraction
 * without depending on each other or on an application.
 */
export const CoreTokens = {
  /** Storage boundary. */
  FileSystem: token<FileSystemPort>('core.file-system'),
  /** Wall-clock boundary. */
  Clock: token<ClockPort>('core.clock'),
  /** Logging boundary. */
  Logger: token<LoggerPort>('core.logger'),
  /** Where the open workspace lives, which may change during a session. */
  WorkspaceRoot: token<WorkspaceRootPort>('core.workspace-root'),
} as const
