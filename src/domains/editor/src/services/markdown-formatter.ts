import { err, lineBreakOf, ok, type Result } from '@mdv/common'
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
    // The lines of the text as Markdown reads it, so a non-breaking space after a
    // `#` comes out as the ordinary one it was meant to be.
    const lines = splitLines(tree.source)
    const roles = rolesOf(tree, lines)
    // Code is copied from the source itself: what looks odd in it is its own.
    const texts = lines.map((line, index) =>
      roles[index] === 'verbatim' ? source.slice(line.start, line.end) : line.text,
    )
    const out = this.print(...rejoined(source, lines, texts, roles), options)
    const endOfLine = options.endOfLine === 'keep' ? lineBreakOf(source) : options.endOfLine
    // Kept if it was there: the formatter tidies Markdown, not the encoding.
    const mark = source.startsWith(BOM) ? BOM : ''
    return ok(mark + out.join(endOfLine) + endOfLine)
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
 * Puts back together the lines of code that only a Unicode separator splits.
 *
 * In prose U+2028 is a line break someone pasted; in code it is a character of
 * the code, and writing an ordinary break in its place would change it.
 */
function rejoined(
  source: string,
  lines: readonly { readonly end: number }[],
  texts: readonly string[],
  roles: readonly LineRole[],
): [string[], LineRole[]] {
  const outTexts: string[] = []
  const outRoles: LineRole[] = []
  texts.forEach((text, index) => {
    const separator = source.charAt(lines[index - 1]?.end ?? source.length)
    const split = /[\u0085\u2028\u2029]/u.test(separator)
    if (split && roles[index] === 'verbatim' && outRoles.at(-1) === 'verbatim') {
      outTexts.push(`${outTexts.pop() ?? ''}${separator}${text}`)
      return
    }
    outTexts.push(text)
    outRoles.push(roles[index] ?? 'text')
  })
  return [outTexts, outRoles]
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
