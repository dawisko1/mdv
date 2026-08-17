import type { TextRange } from '@xmled/common'

/**
 * Category of a completion proposal, used for icons and ordering.
 */
export type CompletionKind = 'element' | 'attribute' | 'value' | 'reference' | 'snippet'

/**
 * One proposal offered at the caret.
 */
export interface CompletionItem {
  /** Text shown in the list. */
  readonly label: string
  /** Category of the proposal. */
  readonly kind: CompletionKind
  /** Secondary text explaining where the proposal comes from. */
  readonly detail?: string
  /** Text inserted in place of {@link CompletionItem.replaceRange}. */
  readonly insertText: string
  /** Range the insertion replaces. */
  readonly replaceRange: TextRange
  /**
   * Caret position after insertion, counted from the start of the inserted
   * text. Defaults to the end of the insertion when absent.
   */
  readonly cursorOffset?: number
  /** Sort weight; higher entries are offered first. */
  readonly score: number
}

/**
 * Position of the caret relative to the XML grammar, as understood by the
 * completion service.
 */
export type CompletionContext =
  | { readonly kind: 'element-name'; readonly prefix: string; readonly replaceRange: TextRange }
  | {
      readonly kind: 'attribute-name'
      readonly element: string
      readonly prefix: string
      readonly replaceRange: TextRange
      /**
       * Attributes already written on the tag being edited.
       *
       * An attribute may appear once per element, so proposing one that is
       * already there is proposing something invalid.
       */
      readonly present: readonly string[]
    }
  | {
      readonly kind: 'attribute-value'
      readonly element: string
      readonly attribute: string
      readonly prefix: string
      readonly replaceRange: TextRange
    }
  | { readonly kind: 'text'; readonly prefix: string; readonly replaceRange: TextRange }
  | { readonly kind: 'none' }

/**
 * Everything the completion service needs to answer one request.
 */
export interface CompletionRequest {
  /** Identifier of the document being edited. */
  readonly documentId: string
  /** Full source of the document. */
  readonly source: string
  /** Caret offset. */
  readonly offset: number
  /** True when the user triggered the request explicitly. */
  readonly explicit?: boolean
}
