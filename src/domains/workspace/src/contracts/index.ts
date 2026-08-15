// noinspection TypeScriptRedundantGenericType

import type { Result } from '@xmled/common'
import type { Preferences } from '../model'
import type { SessionSnapshot } from '../model'

/**
 * A document as the workspace sees it, without any editing concern.
 */
export interface OpenedDocument {
  /** Workspace-unique identifier. */
  readonly id: string
  /** Absolute path of the document. */
  readonly path: string
  /** Title shown on the tab. */
  readonly title: string
  /** Text of the document. */
  readonly content: string
}

/**
 * Everything the workspace needs from the editing domain.
 *
 * Declaring the narrow interface here — rather than importing the editor
 * facade — keeps the two domains independent; the configuration layer binds
 * an adapter between them.
 */
export interface DocumentGateway {
  /**
   * Loads a document.
   *
   * @param path - Absolute path of the document.
   * @returns The document, or `null` when the path holds none.
   */
  open(path: string): Promise<OpenedDocument | null>

  /**
   * Stores a document.
   *
   * @param document - Document to persist.
   */
  save(document: OpenedDocument): Promise<void>

  /**
   * Formats a document.
   *
   * @param source - Text to format.
   * @returns The formatted text, or the reason formatting was refused.
   */
  format(source: string): Result<string, Error>
}

/**
 * Persistence of the user settings.
 */
export interface PreferencesRepository {
  /**
   * Reads the stored settings.
   *
   * @returns The settings defaulted when nothing was stored yet.
   */
  load(): Promise<Preferences>

  /**
   * Stores the settings.
   *
   * @param preferences - Settings to persist.
   */
  save(preferences: Preferences): Promise<void>
}

/**
 * Persistence of the return point.
 */
export interface SessionRepository {
  /**
   * Reads the last snapshot.
   *
   * @returns The snapshot, or `null` on a first run.
   */
  load(): Promise<SessionSnapshot | null>

  /**
   * Stores a snapshot.
   *
   * @param snapshot - Snapshot to persist.
   */
  save(snapshot: SessionSnapshot): Promise<void>
}
