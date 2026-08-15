/**
 * Settings of the auto-format command.
 */
export interface FormatOptions {
  /** Text used for one indentation level. */
  readonly indent: string
  /** Column after which attributes and text are wrapped. */
  readonly maxLineWidth: number
  /** Line separator of the produced document. */
  readonly endOfLine: '\n' | '\r\n'
  /** Elements whose character data is reproduced verbatim. */
  readonly preserveWhitespaceIn: readonly string[]
  /** True when empty elements are rewritten as `<tag />`. */
  readonly selfCloseEmpty: boolean
}

/**
 * Formatting settings applied when the workspace defines none.
 */
export const defaultFormatOptions: FormatOptions = {
  indent: '  ',
  maxLineWidth: 100,
  endOfLine: '\n',
  preserveWhitespaceIn: ['pre', 'code', 'literal'],
  selfCloseEmpty: true,
}
