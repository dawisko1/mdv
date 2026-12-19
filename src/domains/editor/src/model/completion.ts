import type { TextRange } from '@mdv/common'

/**
 * Category of a completion proposal, used for icons and ordering.
 */
export type CompletionKind = 'reference' | 'anchor' | 'language' | 'tag' | 'snippet'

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
 * Position of the caret relative to the Markdown syntax, as understood by the
 * completion service.
 */
export type CompletionContext =
  | {
      /** Inside `[[…` or `](…`: a document, optionally followed by `#anchor`. */
      readonly kind: 'document'
      /** How the link being typed is written. */
      readonly style: 'wiki' | 'inline'
      readonly prefix: string
      readonly replaceRange: TextRange
    }
  | {
      /** Inside `](#…`: a heading of this same document. */
      readonly kind: 'local-anchor'
      readonly prefix: string
      readonly replaceRange: TextRange
    }
  | {
      /** After an opening fence: the language of the code block. */
      readonly kind: 'language'
      readonly prefix: string
      readonly replaceRange: TextRange
    }
  | {
      /** After a `#` that starts a word: a tag. */
      readonly kind: 'tag'
      readonly prefix: string
      readonly replaceRange: TextRange
    }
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
