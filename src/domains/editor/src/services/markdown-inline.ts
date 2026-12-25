import { range, type TextRange } from '@mdv/common'
import type { Diagnostic, MarkdownLink, MarkdownTag } from '../model'

/**
 * What one stretch of inline Markdown contains.
 */
export interface InlineScan {
  /** Links, in source order. */
  readonly links: MarkdownLink[]
  /** Tags, in source order. */
  readonly tags: MarkdownTag[]
  /** Ranges that are not prose: code, destinations, URLs, HTML, tags. */
  readonly masks: TextRange[]
  /** Problems found while scanning. */
  readonly diagnostics: Diagnostic[]
}

const BARE_URL = /https?:\/\/[^\s<>()[\]]+/y
const AUTOLINK = /<((?:https?|mailto|ftp):[^\s<>]*|[^\s<>@]+@[^\s<>]+)>/y
const INLINE_HTML = /<\/?[A-Za-z][A-Za-z0-9-]*(?:\s[^<>]*)?\/?>|<!--[\s\S]*?-->/y
const TAG = /#(\p{L}[\p{L}\p{M}\p{N}_/-]*)/uy
const WORD_CHARACTER = /[\p{L}\p{N}_]/u

/**
 * Reads the inline constructs of a stretch of Markdown.
 *
 * Deliberately lexical and forgiving: a document being typed into is never
 * well formed, and a link half written must not swallow the paragraph after it.
 * Every construct that does not complete is read as the plain text it is.
 *
 * @param source - Whole document.
 * @param start - Offset the stretch starts at.
 * @param end - Offset the stretch ends at, exclusive.
 * @returns What the stretch contains.
 */
export function scanInline(source: string, start: number, end: number): InlineScan {
  return new InlineScanner(source, start, end).scan()
}

/** One pass over one stretch, collecting as it goes. */
class InlineScanner {
  private readonly found: InlineScan = { links: [], tags: [], masks: [], diagnostics: [] }

  /**
   * Creates the scanner.
   *
   * @param source - Whole document.
   * @param start - Offset the stretch starts at.
   * @param end - Offset the stretch ends at, exclusive.
   */
  public constructor(
    private readonly source: string,
    private readonly start: number,
    private readonly end: number,
  ) {}

  /**
   * Walks the stretch once.
   *
   * @returns What the stretch contains.
   */
  public scan(): InlineScan {
    let at = this.start
    while (at < this.end) {
      at = this.step(at)
    }
    return this.found
  }

  /** Reads whatever begins at an offset, returning where to continue. */
  private step(at: number): number {
    switch (this.source[at]) {
      case '\\':
        return at + 2
      case '`':
        return this.codeSpan(at)
      case '!':
        return this.source[at + 1] === '[' ? this.bracketed(at + 1, true) : at + 1
      case '[':
        return this.source[at + 1] === '[' ? this.wikiLink(at) : this.bracketed(at, false)
      case '<':
        return this.angled(at)
      case '#':
        return this.tag(at)
      case 'h':
        return this.bareUrl(at)
      default:
        return at + 1
    }
  }

  /** A run of backticks, closed by a run of the same length. */
  private codeSpan(at: number): number {
    let length = 0
    while (this.source[at + length] === '`') {
      length += 1
    }
    const fence = '`'.repeat(length)
    let search = at + length
    while (search < this.end) {
      const close = this.source.indexOf(fence, search)
      if (close < 0 || close >= this.end) {
        break
      }
      if (this.source[close + length] !== '`') {
        this.found.masks.push(range(at, close + length))
        return close + length
      }
      search = close + length
      while (this.source[search] === '`') {
        search += 1
      }
    }
    return at + length
  }

  /** `[[target#anchor|label]]`. */
  private wikiLink(at: number): number {
    const close = this.source.indexOf(']]', at + 2)
    const newline = this.source.indexOf('\n', at + 2)
    if (close < 0 || close + 2 > this.end || (newline >= 0 && newline < close)) {
      this.found.diagnostics.push({
        message: 'This link is never closed with “]]”',
        range: range(at, at + 2),
        severity: 'warning',
        source: 'markdown',
        code: 'unclosed-wikilink',
      })
      return at + 2
    }
    const innerStart = at + 2
    const inner = this.source.slice(innerStart, close)
    const pipe = inner.indexOf('|')
    const destination = pipe < 0 ? inner : inner.slice(0, pipe)
    const hash = destination.indexOf('#')
    const target = hash < 0 ? destination : destination.slice(0, hash)
    this.found.links.push({
      style: 'wiki',
      target,
      label: pipe < 0 ? destination : inner.slice(pipe + 1),
      range: range(at, close + 2),
      destinationRange: range(innerStart, innerStart + destination.length),
      targetRange: range(innerStart, innerStart + target.length),
      ...(hash < 0 ? {} : { anchor: destination.slice(hash + 1) }),
    })
    if (pipe < 0) {
      this.found.masks.push(range(at, close + 2))
    } else {
      // The label after the pipe is words the reader sees; the rest is not.
      this.found.masks.push(range(at, innerStart + pipe + 1), range(close, close + 2))
    }
    return close + 2
  }

  /** `[label](destination "title")`, or `![alt](source)` when `image` is set. */
  private bracketed(open: number, image: boolean): number {
    const close = this.closingBracket(open)
    if (close < 0 || this.source[close + 1] !== '(') {
      return open + 1
    }
    const destination = this.destination(close + 2)
    if (!destination) {
      return open + 1
    }
    const linkRange = range(image ? open - 1 : open, destination.end)
    const written = this.source.slice(destination.range.start, destination.range.end)
    const hash = written.indexOf('#')
    const target = hash < 0 ? written : written.slice(0, hash)
    this.found.links.push({
      style: image ? 'image' : 'inline',
      target,
      label: this.source.slice(open + 1, close),
      range: linkRange,
      destinationRange: destination.range,
      targetRange: range(destination.range.start, destination.range.start + target.length),
      ...(hash < 0 ? {} : { anchor: written.slice(hash + 1) }),
    })
    if (written.length === 0) {
      this.found.diagnostics.push({
        message: 'This link points nowhere',
        range: linkRange,
        severity: 'warning',
        source: 'markdown',
        code: 'empty-link',
      })
    }
    if (image) {
      this.found.masks.push(linkRange)
    } else {
      this.found.masks.push(range(open, open + 1), range(close, destination.end))
    }
    return destination.end
  }

  /** Finds the `]` closing a `[`, allowing nested brackets, or -1. */
  private closingBracket(open: number): number {
    let depth = 0
    for (let at = open; at < this.end; at += 1) {
      const character = this.source[at]
      if (character === '\\') {
        at += 1
      } else if (character === '[') {
        depth += 1
      } else if (character === ']') {
        depth -= 1
        if (depth === 0) {
          return at
        }
      }
    }
    return -1
  }

  /** Reads `destination "title")` starting just after the `(`, or null. */
  private destination(at: number): { range: TextRange; end: number } | null {
    let cursor = this.skipSpaces(at)
    let span: TextRange
    if (this.source[cursor] === '<') {
      const close = this.source.indexOf('>', cursor)
      if (close < 0 || close >= this.end) {
        return null
      }
      span = range(cursor + 1, close)
      cursor = close + 1
    } else {
      const from = cursor
      cursor = this.endOfBareDestination(cursor)
      span = range(from, cursor)
    }
    cursor = this.skipTitle(this.skipSpaces(cursor))
    if (cursor < 0 || this.source[cursor] !== ')') {
      return null
    }
    return { range: span, end: cursor + 1 }
  }

  /** Finds the end of an unbracketed destination: whitespace or an unbalanced `)`. */
  private endOfBareDestination(from: number): number {
    let cursor = from
    let depth = 0
    while (cursor < this.end) {
      const character = this.source[cursor] ?? ''
      if (/\s/u.test(character)) {
        break
      }
      if (character === '(') {
        depth += 1
      } else if (character === ')') {
        if (depth === 0) {
          break
        }
        depth -= 1
      }
      cursor += 1
    }
    return cursor
  }

  /** Skips an optional quoted title, returning -1 when it never closes. */
  private skipTitle(at: number): number {
    const opener = this.source[at]
    const closer = opener === '"' ? '"' : opener === "'" ? "'" : opener === '(' ? ')' : null
    if (!closer) {
      return at
    }
    const close = this.source.indexOf(closer, at + 1)
    return close < 0 || close >= this.end ? -1 : this.skipSpaces(close + 1)
  }

  /** Skips spaces, tabs and line breaks. */
  private skipSpaces(at: number): number {
    let cursor = at
    while (cursor < this.end && /[ \t\r\n]/u.test(this.source[cursor] ?? '')) {
      cursor += 1
    }
    return cursor
  }

  /** An autolink or a piece of inline HTML, neither of which is prose. */
  private angled(at: number): number {
    AUTOLINK.lastIndex = at
    const auto = AUTOLINK.exec(this.source)
    if (auto && at + auto[0].length <= this.end) {
      const target = auto[1] ?? ''
      const span = range(at, at + auto[0].length)
      this.found.links.push({
        style: 'autolink',
        target,
        label: target,
        range: span,
        destinationRange: range(at + 1, span.end - 1),
        targetRange: range(at + 1, span.end - 1),
      })
      this.found.masks.push(span)
      return span.end
    }
    INLINE_HTML.lastIndex = at
    const html = INLINE_HTML.exec(this.source)
    if (html && at + html[0].length <= this.end) {
      this.found.masks.push(range(at, at + html[0].length))
      return at + html[0].length
    }
    return at + 1
  }

  /** `#tag`, when the `#` does not sit inside a word. */
  private tag(at: number): number {
    if (at > this.start && WORD_CHARACTER.test(this.source[at - 1] ?? '')) {
      return at + 1
    }
    TAG.lastIndex = at
    const match = TAG.exec(this.source)
    if (!match || at + match[0].length > this.end) {
      return at + 1
    }
    const span = range(at, at + match[0].length)
    this.found.tags.push({ name: match[1] ?? '', range: span })
    this.found.masks.push(span)
    return span.end
  }

  /** A bare `https://…` address, which is not prose. */
  private bareUrl(at: number): number {
    if (at > this.start && WORD_CHARACTER.test(this.source[at - 1] ?? '')) {
      return at + 1
    }
    BARE_URL.lastIndex = at
    const match = BARE_URL.exec(this.source)
    if (!match || at + match[0].length > this.end) {
      return at + 1
    }
    this.found.masks.push(range(at, at + match[0].length))
    return at + match[0].length
  }
}
