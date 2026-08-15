/**
 * Lexical category produced by the scanner.
 */
export type XmlTokenKind =
  | 'text'
  | 'comment'
  | 'cdata'
  | 'doctype'
  | 'processing-instruction'
  | 'start-tag-open'
  | 'end-tag-open'
  | 'tag-name'
  | 'attribute-name'
  | 'attribute-equals'
  | 'attribute-value'
  | 'tag-close'
  | 'self-close'
  | 'error'

/**
 * One lexical unit of an XML document.
 */
export interface XmlToken {
  /** Lexical category of the token. */
  readonly kind: XmlTokenKind
  /** Inclusive start offset in the source. */
  readonly start: number
  /** Exclusive end offset in the source. */
  readonly end: number
  /** Raw source text covered by the token. */
  readonly value: string
}
