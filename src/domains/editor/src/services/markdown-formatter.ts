import { err, ok, type Result } from '@mdv/common'
import type { DocumentFormatter, DocumentParser } from '../contracts'
import { defaultFormatOptions, type FormatOptions, type MarkdownTree } from '../model'
import { BOM, splitLines } from './markdown-parser'

const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/u
const ATX_WITHOUT_SPACE = /^ {0,3}(#{2,6})(?=[^#\s])(.*?)[ \t]*$/u
const BULLET = /^([ \t]*)[-*+]([ \t]+)/u
const THEMATIC = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/u
const HARD_BREAK = /\S {2,}$/u

/** How a line of the source is treated. */
type LineRole = 'text' | 'verbatim' | 'fence-open' | 'fence-close'

/**
 * Rewrites a Markdown document into a canonical shape without changing what
 * it says.
 *
 * Everything it does is reversible by eye: one space after a heading's `#`,
 * one bullet marker throughout, a blank line around headings and code blocks,
 * no trailing whitespace except the two spaces that mean a line break, no run
 * of blank lines longer than the settings allow, one line ending at the end.
 * Code blocks and front matter are reproduced byte for byte.
 *
 * A document with a code block that never closes is refused rather than
 * formatted: everything after the fence is code, and "tidying" it would
 * rewrite code the author never meant to be code.
 */
export class MarkdownFormatter implements DocumentFormatter {
  /**
   * Creates the formatter.
   *
   * @param parser - Locates code blocks and front matter.
   * @param defaults - Workspace formatting settings.
   */
  public constructor(
    private readonly parser: DocumentParser,
    private readonly defaults: FormatOptions = defaultFormatOptions,
  ) {}

  /** {@inheritDoc DocumentFormatter.format} */
  public format(source: string, overrides?: Partial<FormatOptions>): Result<string, Error> {
    const tree = this.parser.parse(source)
    const unclosed = tree.diagnostics.find((finding) => finding.code === 'unclosed-fence')
    if (unclosed) {
      return err(new Error(`${unclosed.message}; close it before formatting.`))
    }
    const options: FormatOptions = { ...this.defaults, ...overrides }
    const lines = splitLines(source)
    const roles = rolesOf(tree, lines)
    const out = this.print(
      lines.map((line) => line.text),
      roles,
      options,
    )
    // Kept if it was there: the formatter tidies Markdown, not the encoding.
    const mark = source.startsWith(BOM) ? BOM : ''
    return ok(mark + out.join(options.endOfLine) + options.endOfLine)
  }

  /** Writes the lines out, applying the per-line rewrites and the blank-line rules. */
  private print(
    texts: readonly string[],
    roles: readonly LineRole[],
    options: FormatOptions,
  ): string[] {
    const out: string[] = []
    let blanks = 0
    let needBlank = false
    texts.forEach((raw, index) => {
      const role = roles[index] ?? 'text'
      if (role === 'verbatim') {
        out.push(raw)
        return
      }
      const text = role === 'text' ? this.rewrite(raw, options) : raw.trimEnd()
      if (text.trim().length === 0) {
        blanks += 1
        if (blanks <= options.maxBlankLines && out.length > 0) {
          out.push('')
        }
        needBlank = false
        return
      }
      const opensBlock = role === 'fence-open' || ATX.test(text)
      if ((needBlank || opensBlock) && out.length > 0 && out.at(-1) !== '') {
        out.push('')
      }
      out.push(text)
      blanks = 0
      needBlank = role === 'fence-close' || (role === 'text' && ATX.test(text))
    })
    while (out.at(-1) === '') {
      out.pop()
    }
    return out
  }

  /** Normalises one line of prose. */
  private rewrite(line: string, options: FormatOptions): string {
    const heading = ATX_WITHOUT_SPACE.exec(line)
    if (heading) {
      return `${heading[1] ?? '#'} ${heading[2] ?? ''}`.trimEnd()
    }
    const atx = ATX.exec(line)
    if (atx) {
      const text = (atx[2] ?? '').trim()
      return text.length > 0 ? `${atx[1] ?? '#'} ${text}` : (atx[1] ?? '#')
    }
    const trimmed = HARD_BREAK.test(line) ? `${line.trimEnd()}  ` : line.trimEnd()
    if (THEMATIC.test(trimmed)) {
      return trimmed
    }
    return trimmed.replace(
      BULLET,
      (_whole, indent: string, gap: string) => `${indent}${options.bullet}${gap}`,
    )
  }
}

/**
 * Decides, for each line, whether it is prose to tidy or text to keep as it is.
 *
 * @param tree - Parsed document.
 * @param lines - Its lines.
 * @returns One role per line.
 */
function rolesOf(tree: MarkdownTree, lines: readonly { start: number }[]): LineRole[] {
  const roles: LineRole[] = lines.map(() => 'text')
  const lineAt = (offset: number): number => {
    let low = 0
    let high = lines.length - 1
    while (low < high) {
      const middle = Math.ceil((low + high) / 2)
      if ((lines[middle]?.start ?? 0) <= offset) {
        low = middle
      } else {
        high = middle - 1
      }
    }
    return low
  }
  for (const block of tree.blocks) {
    if (block.kind !== 'code' && block.kind !== 'front-matter' && block.kind !== 'html') {
      continue
    }
    const first = lineAt(block.range.start)
    const last = lineAt(block.range.end)
    for (let at = first; at <= last; at += 1) {
      roles[at] = 'verbatim'
    }
    const fenced = block.kind === 'code' && 'openRange' in block && block.openRange !== undefined
    if (fenced && /^\S/u.test(tree.source.slice(block.range.start, block.range.start + 1))) {
      roles[first] = 'fence-open'
      roles[last] = 'fence-close'
    }
  }
  return roles
}
