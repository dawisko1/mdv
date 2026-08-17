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
  /** Text the workspace holds: the whole document, or a window of it. */
  readonly content: string
  /**
   * Where the held text sits in the document, when it is only part of one.
   *
   * The workspace does not decide this and does not interpret it — how much of
   * a document can be held is the editing domain's judgement (ADR 034). It is
   * carried because it must come back on a save: without it, the held window
   * would be written over the whole file.
   */
  readonly window?: DocumentSlice
}

/**
 * A document, and where in its held text a position now sits.
 *
 * Moving the window replaces the text, so an offset into the old text means
 * nothing afterwards; both are returned so the reader stays where they were
 * looking (ADR 034).
 */
export interface RevealedDocument {
  /** The document, with whatever part now covers the position. */
  readonly document: OpenedDocument
  /** The position, as an offset into {@link OpenedDocument.content}. */
  readonly at: number
}

/**
 * Which part of a document is being held.
 *
 * Offsets are in bytes, which is what the storage measures. Stated here rather
 * than imported so the workspace still depends on nothing but itself.
 */
export interface DocumentSlice {
  /** Byte offset the held text begins at. */
  readonly start: number
  /** Byte offset just past it. */
  readonly end: number
  /** Size of the whole document, for anything reporting progress through it. */
  readonly totalBytes: number
  /**
   * Number of the document's line the held text starts on.
   *
   * Carried but not derived: which line a byte offset falls on is a fact about
   * the document that only the editing domain can answer, and answering it costs
   * a count the workspace has no business running (ADR 036). Absent when that
   * count has not reached this far.
   */
  readonly firstLine?: number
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
   * Moves a partly-held document's window to cover a position.
   *
   * Returns the document unchanged when it is held whole, or when the position
   * is already inside what is held — which is the common case, and why the
   * workspace may ask on every caret move without weighing it up first.
   *
   * @param document - Document being read.
   * @param at - Character offset within the held text.
   * @returns The document, with whatever part now covers the position.
   */
  reveal(document: OpenedDocument, at: number): Promise<RevealedDocument>

  /**
   * Moves a partly-held document's window to a position in the document.
   *
   * A position outside the held text has no offset into it, so "go to the end
   * of a two-gigabyte file" cannot be said in held-text coordinates (ADR 034).
   *
   * @param document - Document being read.
   * @param at - Byte offset in the whole document.
   * @returns The document, and where that position sits in the held text.
   */
  revealByte(document: OpenedDocument, at: number): Promise<RevealedDocument>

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

  /**
   * Applies every correction the editing domain can make without guessing.
   *
   * @param documentId - Document the text belongs to.
   * @param source - Text to correct.
   * @returns The corrected text and an account of what changed.
   */
  fixAll(documentId: string, source: string): CorrectionOutcome

  /**
   * Applies every correction to the *whole* document, not just the held text.
   *
   * The counterpart of {@link DocumentGateway.fixAll} for a document too large
   * to hold: correcting the window and reporting success is a promise the
   * button does not keep (ADR 036).
   *
   * @param document - Document to correct, carrying the window it is held by.
   * @returns How much was corrected and how much still needs a person.
   */
  fixAllInFile(document: OpenedDocument): Promise<CorrectionOutcome>
}

/**
 * What correcting a document achieved.
 *
 * The counts are what the workbench reports back to the user: how much was
 * repaired, and how much still needs a person — a reference pointing at a
 * document that does not exist cannot be guessed at.
 */
export interface CorrectionOutcome {
  /** Text after every applicable correction. */
  readonly content: string
  /** Corrections that were applied. */
  readonly applied: number
  /** Findings that no correction could resolve. */
  readonly unfixable: number
}

/**
 * Announced once a document has been written to storage.
 *
 * It carries the text that was actually written — after formatting on save,
 * for instance — so a listener never has to read storage back to learn what
 * the views should now show.
 */
export interface DocumentSaved {
  /** Document that was written. */
  readonly documentId: string
  /** Path it was written to. */
  readonly path: string
  /** Text that reached storage. */
  readonly content: string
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
