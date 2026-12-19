/**
 * Settings of the auto-format command.
 */
export interface FormatOptions {
  /** Text used for one level of list nesting. */
  readonly indent: string
  /** Line separator of the produced document. */
  readonly endOfLine: '\n' | '\r\n'
  /** Marker every bullet list item is rewritten to use. */
  readonly bullet: '-' | '*' | '+'
  /** Most blank lines kept in a row outside code. */
  readonly maxBlankLines: number
}

/**
 * Formatting settings applied when the workspace defines none.
 */
export const defaultFormatOptions: FormatOptions = {
  indent: '  ',
  endOfLine: '\n',
  bullet: '-',
  maxBlankLines: 1,
}
