import { range, type TextRange } from '@mdv/common'
import type { DocumentParser } from '../contracts'
import {
  readableSource,
  slugify,
  type Diagnostic,
  type MarkdownBlock,
  type MarkdownBlockKind,
  type MarkdownCodeBlock,
  type MarkdownHeading,
  type MarkdownLink,
  type MarkdownProse,
  type MarkdownTag,
  type MarkdownTree,
} from '../model'
import { scanInline } from './markdown-inline'

/** One line of the source, without its terminator. */
interface Line {
  /** Offset of the first character. */
  readonly start: number
  /** Offset just past the last character, terminator excluded. */
  readonly end: number
  /** Text of the line. */
  readonly text: string
}

const FENCE_OPEN = /^( {0,3})(`{3,}|~{3,})(.*)$/
const ATX = /^( {0,3})(#{1,6})(?=[ \t]|$)(.*)$/
const ATX_WITHOUT_SPACE = /^ {0,3}(#{2,6})(?=[^#\s])/
const SETEXT = /^ {0,3}(=+|-+)[ \t]*$/
const THEMATIC = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/
const QUOTE = /^ {0,3}> ?/
const LIST_ITEM = /^([ \t]*)([-*+]|\d{1,9}[.)])([ \t]+(?:\[[ xX]\][ \t]+)?|$)/
const HTML_BLOCK = /^ {0,3}<(?:\/?[A-Za-z][A-Za-z0-9-]*(?:[\s/>]|$)|!--)/
const TABLE_DELIMITER = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(?:\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/
// `[^1]: text` is a footnote, not a link: its label may not start with a caret.
const DEFINITION = /^ {0,3}\[([^\]^][^\]]*)\]:[ \t]*(<[^>]*>|\S+)/
const FRONT_MATTER = /^---[ \t]*$/
const FRONT_MATTER_END = /^(?:---|\.\.\.)[ \t]*$/

/** The byte order mark some editors write at the start of a UTF-8 file. */
export const BOM = '\uFEFF'

/**
 * Turns Markdown source into a tolerant tree of blocks, links and prose.
 *
 * Line-oriented on purpose: Markdown's block structure is decided a line at a
 * time, and a parser that never backtracks further than one line is one that
 * stays fast and correct on a document being typed into. The tree is not a
 * renderer's tree — it holds what the editor reasons about (headings, fences,
 * links, prose) and the ranges to reason about them at.
 */
export class MarkdownParser implements DocumentParser {
  /** {@inheritDoc DocumentParser.parse} */
  public parse(source: string): MarkdownTree {
    return new TreeBuilder(source).build()
  }
}

/** One parse of one document. */
class TreeBuilder {
  private readonly source: string

  private readonly lines: readonly Line[]

  private index = 0

  private readonly blocks: MarkdownBlock[] = []

  private readonly headings: MarkdownHeading[] = []

  private readonly codeBlocks: MarkdownCodeBlock[] = []

  private readonly links: MarkdownLink[] = []

  private readonly prose: MarkdownProse[] = []

  private readonly tags: MarkdownTag[] = []

  private readonly diagnostics: Diagnostic[] = []

  private readonly slugCounts = new Map<string, number>()

  /**
   * Creates the builder.
   *
   * @param source - Text to parse.
   */
  public constructor(source: string) {
    this.source = readableSource(source)
    this.lines = splitLines(this.source)
  }

  /**
   * Parses the whole document.
   *
   * @returns The tree.
   */
  public build(): MarkdownTree {
    this.frontMatter()
    while (this.index < this.lines.length) {
      this.block()
    }
    this.checkHeadingLevels()
    this.checkLocalAnchors()
    return {
      source: this.source,
      blocks: this.blocks,
      headings: this.headings,
      codeBlocks: this.codeBlocks,
      links: this.links,
      prose: this.prose,
      tags: this.tags,
      diagnostics: this.diagnostics.sort((left, right) => left.range.start - right.range.start),
    }
  }

  /** Reads a YAML block fenced by `---` on the very first line. */
  private frontMatter(): void {
    const first = this.lines[0]
    if (!first || !FRONT_MATTER.test(first.text)) {
      return
    }
    const close = this.lines.findIndex((line, at) => at > 0 && FRONT_MATTER_END.test(line.text))
    if (close < 0) {
      return
    }
    this.push({ kind: 'front-matter', range: this.span(0, close) })
    this.index = close + 1
  }

  /** Reads the block starting at the current line. */
  private block(): void {
    const line = this.current()
    if (isBlank(line.text)) {
      this.index += 1
      return
    }
    if (FENCE_OPEN.test(line.text) && this.fencedCode()) {
      return
    }
    if (ATX.test(line.text)) {
      this.atxHeading()
    } else if (THEMATIC.test(line.text)) {
      this.single('thematic-break')
    } else if (QUOTE.test(line.text)) {
      this.quote()
    } else if (LIST_ITEM.test(line.text)) {
      this.listItem()
    } else if (HTML_BLOCK.test(line.text)) {
      this.untilBlank('html', false)
    } else if (this.startsTable()) {
      this.untilBlank('table', true)
    } else if (DEFINITION.test(line.text)) {
      this.definition()
    } else if (indentOf(line.text) >= 4) {
      this.indentedCode()
    } else {
      this.paragraph()
    }
  }

  /** A fence and the code up to its closing fence, or to the end when it never closes. */
  private fencedCode(): boolean {
    const line = this.current()
    const match = FENCE_OPEN.exec(line.text)
    const fence = match?.[2] ?? ''
    const info = (match?.[3] ?? '').trim()
    if (fence.startsWith('`') && info.includes('`')) {
      return false
    }
    const closing = new RegExp(`^ {0,3}${fence[0] === '`' ? '`' : '~'}{${fence.length},}[ \\t]*$`)
    const openAt = this.index
    let closeAt = -1
    for (let at = openAt + 1; at < this.lines.length; at += 1) {
      if (closing.test(this.lines[at]?.text ?? '')) {
        closeAt = at
        break
      }
    }
    const lastAt = closeAt < 0 ? this.lines.length - 1 : closeAt
    const openRange = range(line.start, line.end)
    const next = this.lines[openAt + 1]
    const contentStart = next ? next.start : line.end
    const contentEnd = closeAt < 0 ? this.source.length : (this.lines[closeAt]?.start ?? line.end)
    const closeLine = closeAt < 0 ? undefined : this.lines[closeAt]
    const block: MarkdownCodeBlock = {
      kind: 'code',
      range: this.span(openAt, lastAt),
      fence,
      language: info.split(/\s+/u)[0] ?? '',
      openRange,
      contentRange: range(contentStart, Math.max(contentStart, contentEnd)),
      ...(closeLine ? { closeRange: range(closeLine.start, closeLine.end) } : {}),
    }
    if (closeAt < 0) {
      this.diagnostics.push({
        message: `This code block is never closed with “${fence}”`,
        range: openRange,
        severity: 'error',
        source: 'markdown',
        code: 'unclosed-fence',
      })
    }
    this.codeBlocks.push(block)
    this.push(block)
    this.index = lastAt + 1
    return true
  }

  /** `## Heading ##`. */
  private atxHeading(): void {
    const line = this.current()
    const match = ATX.exec(line.text)
    const indent = match?.[1]?.length ?? 0
    const marks = match?.[2] ?? '#'
    const rest = match?.[3] ?? ''
    const markerStart = line.start + indent
    const content = stripClosingHashes(rest)
    const leading = content.length - content.trimStart().length
    const textStart = markerStart + marks.length + leading
    const text = content.trim()
    this.heading({
      level: marks.length,
      text,
      range: range(line.start, line.end),
      textRange: range(textStart, textStart + text.length),
      markerRange: range(markerStart, markerStart + marks.length),
      style: 'atx',
    })
    this.index += 1
  }

  /** Records a heading and the prose it carries. */
  private heading(input: Omit<MarkdownHeading, 'kind' | 'slug'>): void {
    const heading: MarkdownHeading = { kind: 'heading', ...input, slug: this.slugOf(input.text) }
    this.headings.push(heading)
    this.push(heading)
    this.inline(heading.textRange.start, heading.textRange.end, [], true)
  }

  /** Consecutive `>` lines. */
  private quote(): void {
    const from = this.index
    const markers: TextRange[] = []
    while (this.index < this.lines.length && QUOTE.test(this.current().text)) {
      const line = this.current()
      markers.push(range(line.start, line.start + (QUOTE.exec(line.text)?.[0].length ?? 0)))
      this.index += 1
    }
    const span = this.span(from, this.index - 1)
    this.push({ kind: 'quote', range: span })
    this.inline(span.start, span.end, markers, true)
  }

  /** One list item and the lines that continue it. */
  private listItem(): void {
    const from = this.index
    const line = this.current()
    const marker = LIST_ITEM.exec(line.text)?.[0] ?? ''
    this.index += 1
    while (this.index < this.lines.length) {
      const next = this.current()
      if (isBlank(next.text) || this.interrupts(next.text)) {
        break
      }
      this.index += 1
    }
    const span = this.span(from, this.index - 1)
    this.push({ kind: 'list-item', range: span })
    this.inline(span.start, span.end, [range(line.start, line.start + marker.length)], true)
  }

  /** A paragraph, which may turn out to be a setext heading. */
  private paragraph(): void {
    const from = this.index
    this.flagMissingHeadingSpace(this.current())
    this.index += 1
    while (this.index < this.lines.length) {
      const next = this.current()
      if (isBlank(next.text)) {
        break
      }
      if (SETEXT.test(next.text)) {
        this.setextHeading(from, next)
        return
      }
      if (this.interrupts(next.text)) {
        break
      }
      this.flagMissingHeadingSpace(next)
      this.index += 1
    }
    const span = this.span(from, this.index - 1)
    this.push({ kind: 'paragraph', range: span })
    this.inline(span.start, span.end, [], true)
  }

  /** Turns the paragraph read so far into a heading underlined by `underline`. */
  private setextHeading(from: number, underline: Line): void {
    const first = this.lines[from] ?? underline
    const last = this.lines[this.index - 1] ?? first
    const raw = this.source.slice(first.start, last.end)
    const leading = raw.length - raw.trimStart().length
    const text = raw.trim()
    const textStart = first.start + leading
    this.heading({
      level: underline.text.trim().startsWith('=') ? 1 : 2,
      text: text.replace(/\s*\n\s*/gu, ' '),
      range: range(first.start, underline.end),
      textRange: range(textStart, textStart + text.length),
      markerRange: range(underline.start, underline.end),
      style: 'setext',
    })
    this.index += 1
  }

  /** `[label]: destination`, which defines a link and says nothing in words. */
  private definition(): void {
    const line = this.current()
    const match = DEFINITION.exec(line.text)
    const label = match?.[1] ?? ''
    const written = match?.[2] ?? ''
    const bracketed = written.startsWith('<')
    const destination = bracketed ? written.slice(1, -1) : written
    const destinationStart =
      line.start + (match?.[0].length ?? 0) - written.length + (bracketed ? 1 : 0)
    const hash = destination.indexOf('#')
    const target = hash < 0 ? destination : destination.slice(0, hash)
    this.links.push({
      style: 'definition',
      target,
      label,
      range: range(line.start, line.end),
      destinationRange: range(destinationStart, destinationStart + destination.length),
      targetRange: range(destinationStart, destinationStart + target.length),
      ...(hash < 0 ? {} : { anchor: destination.slice(hash + 1) }),
    })
    this.single('paragraph')
  }

  /** Lines indented by four or more, which are code. */
  private indentedCode(): void {
    const from = this.index
    let last = from
    while (this.index < this.lines.length) {
      const line = this.current()
      if (!isBlank(line.text) && indentOf(line.text) < 4) {
        break
      }
      if (!isBlank(line.text)) {
        last = this.index
      }
      this.index += 1
    }
    this.index = last + 1
    const span = this.span(from, last)
    const block: MarkdownCodeBlock = {
      kind: 'code',
      range: span,
      fence: 'indent',
      language: '',
      contentRange: span,
    }
    this.codeBlocks.push(block)
    this.push(block)
  }

  /** A block of one kind running to the next blank line. */
  private untilBlank(kind: MarkdownBlockKind, scan: boolean): void {
    const from = this.index
    while (this.index < this.lines.length && !isBlank(this.current().text)) {
      this.index += 1
    }
    const span = this.span(from, this.index - 1)
    this.push({ kind, range: span })
    if (scan) {
      // Cells carry links and tags worth indexing, but a table is not prose.
      this.inline(span.start, span.end, [], false)
    }
  }

  /** A block of one line. */
  private single(kind: MarkdownBlockKind): void {
    this.push({ kind, range: this.span(this.index, this.index) })
    this.index += 1
  }

  /** True when the current line opens a table: it holds a pipe and a delimiter row follows. */
  private startsTable(): boolean {
    const next = this.lines[this.index + 1]
    return (
      this.current().text.includes('|') && next !== undefined && TABLE_DELIMITER.test(next.text)
    )
  }

  /** True when a line starts a block that ends the paragraph or item before it. */
  private interrupts(text: string): boolean {
    return (
      FENCE_OPEN.test(text) ||
      ATX.test(text) ||
      THEMATIC.test(text) ||
      QUOTE.test(text) ||
      LIST_ITEM.test(text) ||
      HTML_BLOCK.test(text)
    )
  }

  /**
   * Scans a stretch for links and tags, and records it as prose when it is.
   *
   * @param start - Offset of the stretch.
   * @param end - End of the stretch.
   * @param markers - Ranges inside it that are block syntax, not words.
   * @param prose - True when the stretch is natural language.
   */
  private inline(start: number, end: number, markers: readonly TextRange[], prose: boolean): void {
    const scan = scanInline(this.source, start, end)
    this.links.push(...scan.links)
    this.tags.push(...scan.tags)
    this.diagnostics.push(...scan.diagnostics)
    if (prose) {
      this.prose.push({
        text: masked(this.source, start, end, [...markers, ...scan.masks]),
        range: range(start, end),
      })
    }
  }

  /** `##Heading` — almost certainly a heading missing its space. */
  private flagMissingHeadingSpace(line: Line): void {
    const match = ATX_WITHOUT_SPACE.exec(line.text)
    if (!match) {
      return
    }
    const marks = match[1] ?? ''
    const start = line.start + line.text.indexOf(marks)
    this.diagnostics.push({
      message: 'A heading needs a space after its “#”',
      range: range(start, start + marks.length),
      severity: 'warning',
      source: 'markdown',
      code: 'heading-space',
      suggestions: [`${marks} `],
    })
  }

  /** Reports headings that skip a level, which breaks the outline. */
  private checkHeadingLevels(): void {
    let previous = 0
    for (const heading of this.headings) {
      if (previous > 0 && heading.level > previous + 1) {
        const expected = previous + 1
        this.diagnostics.push({
          message: `Heading level ${heading.level} follows level ${previous}; expected ${expected}`,
          range: heading.markerRange,
          severity: 'warning',
          source: 'markdown',
          code: 'heading-increment',
          ...(heading.style === 'atx' ? { suggestions: ['#'.repeat(expected)] } : {}),
        })
      }
      previous = heading.level
    }
  }

  /** Reports `[x](#anchor)` links to a heading this document does not have. */
  private checkLocalAnchors(): void {
    const slugs = new Set(this.headings.map((heading) => heading.slug))
    for (const link of this.links) {
      if (link.style !== 'inline' || link.target !== '' || link.anchor === undefined) {
        continue
      }
      if (!slugs.has(slugify(link.anchor))) {
        this.diagnostics.push({
          message: `This document has no heading “#${link.anchor}”`,
          range: link.destinationRange,
          severity: 'warning',
          source: 'markdown',
          code: 'unknown-local-anchor',
        })
      }
    }
  }

  /** Derives a heading's anchor, numbering repeats the way GitHub does. */
  private slugOf(text: string): string {
    const base = slugify(text)
    const seen = this.slugCounts.get(base) ?? 0
    this.slugCounts.set(base, seen + 1)
    return seen === 0 ? base : `${base}-${seen}`
  }

  /** Records a block. */
  private push(block: MarkdownBlock): void {
    this.blocks.push(block)
  }

  /** The line being read. */
  private current(): Line {
    return (
      this.lines[this.index] ?? { start: this.source.length, end: this.source.length, text: '' }
    )
  }

  /** Range from the start of one line to the end of another. */
  private span(from: number, to: number): TextRange {
    const first = this.lines[from]
    const last = this.lines[to] ?? first
    return range(first?.start ?? 0, last?.end ?? 0)
  }
}

/**
 * Splits a source into lines, keeping offsets into the original text.
 *
 * @param source - Text to split.
 * @returns The lines, terminators excluded.
 */
export function splitLines(source: string): Line[] {
  const lines: Line[] = []
  // A byte order mark is not text: left on the first line, it stops `# Title`
  // from being a heading. Skipped, so every offset still points into the source.
  let start = source.startsWith(BOM) ? BOM.length : 0
  while (start <= source.length) {
    const newline = source.indexOf('\n', start)
    const stop = newline < 0 ? source.length : newline
    const end = stop > start && source[stop - 1] === '\r' ? stop - 1 : stop
    lines.push({ start, end, text: source.slice(start, end) })
    if (newline < 0) {
      break
    }
    start = newline + 1
  }
  return lines
}

/** True when a line holds nothing visible. */
function isBlank(text: string): boolean {
  return text.trim().length === 0
}

/** Width of a line's indentation, a tab counting as four. */
function indentOf(text: string): number {
  let width = 0
  for (const character of text) {
    if (character === ' ') {
      width += 1
    } else if (character === '\t') {
      width += 4
    } else {
      break
    }
  }
  return width
}

/** Drops the optional `###` that may close an ATX heading. */
function stripClosingHashes(text: string): string {
  return text.replace(/[ \t]+#+[ \t]*$/u, '').replace(/^[ \t]*#+[ \t]*$/u, '')
}

/**
 * Copies a stretch with the masked ranges blanked out.
 *
 * Blanked rather than removed, so every offset in the result is still an offset
 * into the document — the language rules report positions, and a position in a
 * shortened copy points at the wrong word.
 */
function masked(source: string, start: number, end: number, masks: readonly TextRange[]): string {
  const characters = source.slice(start, end).split('')
  for (const mask of masks) {
    for (let at = Math.max(mask.start, start); at < Math.min(mask.end, end); at += 1) {
      if (characters[at - start] !== '\n') {
        characters[at - start] = ' '
      }
    }
  }
  return characters.join('')
}
