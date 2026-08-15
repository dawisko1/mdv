import type { TextRange } from '@xmled/common'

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
 */
export interface EditorDocument extends DocumentDescriptor {
  /** Current text. */
  readonly content: string
  /** Monotonic revision, incremented on every applied edit. */
  readonly version: number
  /** True when the in-memory text differs from storage. */
  readonly dirty: boolean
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
