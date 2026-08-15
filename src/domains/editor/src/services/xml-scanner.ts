import type { XmlToken, XmlTokenKind } from '../model'

const NAME_START = /[A-Za-z_:]/
const NAME_PART = /[-A-Za-z0-9_:.]/
const WHITESPACE = /\s/

interface Cursor {
  readonly source: string
  index: number
  readonly tokens: XmlToken[]
}

/**
 * Error tolerant XML lexer.
 *
 * The scanner never throws: unfinished tags, stray `<` characters, and
 * unterminated strings all produce tokens so that the editor keeps working
 * while the user types.
 */
export class XmlScanner {
  /**
   * Splits a document into tokens.
   *
   * @param source - Document to scan.
   * @returns The tokens in source order, covering the whole document.
   */
  public scan(source: string): readonly XmlToken[] {
    const cursor: Cursor = { source, index: 0, tokens: [] }
    while (cursor.index < source.length) {
      if (source[cursor.index] === '<') {
        this.scanMarkup(cursor)
      } else {
        this.scanText(cursor)
      }
    }
    return cursor.tokens
  }

  /** Consumes character data up to the next markup delimiter. */
  private scanText(cursor: Cursor): void {
    const next = cursor.source.indexOf('<', cursor.index)
    const end = next === -1 ? cursor.source.length : next
    this.push(cursor, 'text', cursor.index, end)
    cursor.index = end
  }

  /** Dispatches on the markup construct starting at the cursor. */
  private scanMarkup(cursor: Cursor): void {
    const { source, index } = cursor
    if (source.startsWith('<!--', index)) {
      this.scanDelimited(cursor, 'comment', '-->')
    } else if (source.startsWith('<![CDATA[', index)) {
      this.scanDelimited(cursor, 'cdata', ']]>')
    } else if (source.startsWith('<?', index)) {
      this.scanDelimited(cursor, 'processing-instruction', '?>')
    } else if (source.startsWith('<!', index)) {
      this.scanDelimited(cursor, 'doctype', '>')
    } else if (source.startsWith('</', index)) {
      this.scanEndTag(cursor)
    } else if (NAME_START.test(source[index + 1] ?? '')) {
      this.scanStartTag(cursor)
    } else {
      this.push(cursor, 'text', index, index + 1)
      cursor.index += 1
    }
  }

  /** Consumes a construct that ends with a fixed delimiter. */
  private scanDelimited(cursor: Cursor, kind: XmlTokenKind, terminator: string): void {
    const found = cursor.source.indexOf(terminator, cursor.index + 2)
    const end = found === -1 ? cursor.source.length : found + terminator.length
    this.push(cursor, kind, cursor.index, end)
    cursor.index = end
  }

  /** Consumes `</name>`, tolerating a missing `>`. */
  private scanEndTag(cursor: Cursor): void {
    this.push(cursor, 'end-tag-open', cursor.index, cursor.index + 2)
    cursor.index += 2
    this.scanName(cursor, 'tag-name')
    this.skipWhitespace(cursor)
    if (cursor.source[cursor.index] === '>') {
      this.push(cursor, 'tag-close', cursor.index, cursor.index + 1)
      cursor.index += 1
    }
  }

  /** Consumes `<name attr="value" ...>` or its self-closing form. */
  private scanStartTag(cursor: Cursor): void {
    this.push(cursor, 'start-tag-open', cursor.index, cursor.index + 1)
    cursor.index += 1
    this.scanName(cursor, 'tag-name')
    this.scanAttributes(cursor)
  }

  /** Consumes attributes until the tag closes, the input ends, or a new tag starts. */
  private scanAttributes(cursor: Cursor): void {
    for (;;) {
      this.skipWhitespace(cursor)
      const { source, index } = cursor
      if (index >= source.length || source[index] === '<') {
        return
      }
      if (source.startsWith('/>', index)) {
        this.push(cursor, 'self-close', index, index + 2)
        cursor.index += 2
        return
      }
      if (source[index] === '>') {
        this.push(cursor, 'tag-close', index, index + 1)
        cursor.index += 1
        return
      }
      if (!this.scanName(cursor, 'attribute-name')) {
        this.push(cursor, 'error', index, index + 1)
        cursor.index += 1
        continue
      }
      this.scanAttributeAssignment(cursor)
    }
  }

  /** Consumes the `= "value"` part of an attribute when present. */
  private scanAttributeAssignment(cursor: Cursor): void {
    const restore = cursor.index
    this.skipWhitespace(cursor)
    if (cursor.source[cursor.index] !== '=') {
      cursor.index = restore
      return
    }
    this.push(cursor, 'attribute-equals', cursor.index, cursor.index + 1)
    cursor.index += 1
    this.skipWhitespace(cursor)
    this.scanAttributeValue(cursor)
  }

  /** Consumes a quoted or bare attribute value. */
  private scanAttributeValue(cursor: Cursor): void {
    const { source, index } = cursor
    const quote = source[index]
    if (quote === '"' || quote === "'") {
      const closing = source.indexOf(quote, index + 1)
      const end = closing === -1 ? source.length : closing + 1
      this.push(cursor, 'attribute-value', index, end)
      cursor.index = end
      return
    }
    let end = index
    while (
      end < source.length &&
      !WHITESPACE.test(source[end] ?? '') &&
      !'>/<'.includes(source[end] ?? '')
    ) {
      end += 1
    }
    if (end > index) {
      this.push(cursor, 'attribute-value', index, end)
      cursor.index = end
    }
  }

  /** Consumes an XML name, reporting whether one was present. */
  private scanName(cursor: Cursor, kind: XmlTokenKind): boolean {
    const { source, index } = cursor
    if (!NAME_START.test(source[index] ?? '')) {
      return false
    }
    let end = index + 1
    while (end < source.length && NAME_PART.test(source[end] ?? '')) {
      end += 1
    }
    this.push(cursor, kind, index, end)
    cursor.index = end
    return true
  }

  /** Advances the cursor over insignificant whitespace inside a tag. */
  private skipWhitespace(cursor: Cursor): void {
    while (
      cursor.index < cursor.source.length &&
      WHITESPACE.test(cursor.source[cursor.index] ?? '')
    ) {
      cursor.index += 1
    }
  }

  /** Appends one token to the output. */
  private push(cursor: Cursor, kind: XmlTokenKind, start: number, end: number): void {
    cursor.tokens.push({ kind, start, end, value: cursor.source.slice(start, end) })
  }
}
