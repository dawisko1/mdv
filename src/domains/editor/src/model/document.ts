import type { TextRange } from '@xmled/common'
import type { DocumentSlice } from './loading'

/**
 * Stable identifier of a document inside a workspace, used as the left hand
 * side of a `<reference to="doc#anchor" />` target.
 */
export type DocumentId = string

/**
 * Listing entry describing a document without loading its contents.
 */
export interface DocumentDescriptor {
  /** Workspace-unique identifier. */
  readonly id: DocumentId
  /** Absolute path on disk. */
  readonly path: string
  /** Display title, derived from the file name or the root element. */
  readonly title: string
}

/**
 * A document loaded in the editor.
 *
 * `content` is what the editor holds, which for a document too large to hold
 * is a window of it rather than all of it. Everything above this type works the
 * same either way; the difference is stated in {@link EditorDocument.window}
 * rather than left to be inferred, so a consumer that must care can, and one
 * that need not, does not (ADR 034).
 */
export interface EditorDocument extends DocumentDescriptor {
  /** Text the editor holds: the whole document, or a window of it. */
  readonly content: string
  /** Monotonic revision, incremented on every applied edit. */
  readonly version: number
  /** True when the in-memory text differs from storage. */
  readonly dirty: boolean
  /**
   * Where the held text sits in the document, when it is only part of one.
   *
   * Absent for the ordinary case, which is the one to reason about first: a
   * document that fits is a document whose window is the whole of it, and
   * saying so with a value nobody reads would be worse than saying nothing.
   */
  readonly window?: DocumentSlice
}

/**
 * Reports whether a document is being held a window at a time.
 *
 * @param document - Document to test.
 * @returns True when the editor holds part of it rather than all of it.
 */
export function isWindowed(document: EditorDocument): document is EditorDocument & {
  readonly window: DocumentSlice
} {
  return document.window !== undefined
}

/**
 * A pair of ranges describing an opening tag and its closing tag.
 */
export interface TagMatch {
  /** Range of the opening tag name. */
  readonly open: TextRange
  /** Range of the closing tag name. */
  readonly close: TextRange
  /** Name of the matched element. */
  readonly name: string
}

/**
 * Node of the document outline shown by the tree view.
 */
export interface OutlineNode {
  /** Identifier unique within the outline. */
  readonly id: string
  /** Element name. */
  readonly name: string
  /** Short summary of the element, usually its id or first text child. */
  readonly detail: string
  /** Range the node maps to in the source. */
  readonly range: TextRange
  /** Offset the editor scrolls to when the node is activated. */
  readonly selectionOffset: number
  /** Nested outline nodes. */
  readonly children: readonly OutlineNode[]
}
