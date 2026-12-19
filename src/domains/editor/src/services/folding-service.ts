import { range, type TextRange } from '@mdv/common'
import type { MarkdownHeading, MarkdownTree } from '../model'

/**
 * Computes the regions of a document that can be collapsed.
 *
 * Two things fold in Markdown: a heading folds the section beneath it, up to
 * the next heading of the same or a higher level, and a fenced code block or a
 * front matter folds its contents. The rule — keep the line that opens the
 * region visible, hide the rest — is decided here rather than by whichever
 * grammar the view happens to use.
 */
export class FoldingService {
  /**
   * Finds the region that folds away from a given line.
   *
   * @param tree - Parsed document.
   * @param lineStart - Offset of the first character of the line.
   * @param lineEnd - Offset just past the last character of the line.
   * @returns The range to collapse, or `null` when the line opens nothing.
   */
  public foldableAt(tree: MarkdownTree, lineStart: number, lineEnd: number): TextRange | null {
    return (
      this.regions(tree).find((region) => region.opener >= lineStart && region.opener <= lineEnd)
        ?.range ?? null
    )
  }

  /**
   * Lists every foldable region of a document.
   *
   * @param tree - Parsed document.
   * @returns The collapsible ranges and the offset of the line each one hangs from.
   */
  public regions(tree: MarkdownTree): { readonly opener: number; readonly range: TextRange }[] {
    const blocks = tree.blocks
      .filter((block) => block.kind === 'code' || block.kind === 'front-matter')
      .map((block) => ({
        opener: block.range.start,
        range: this.blockBody(tree.source, block.range),
      }))
    const sections = tree.headings.map((heading, index) => ({
      opener: heading.range.start,
      range: this.sectionBody(tree, heading, index),
    }))
    return [...blocks, ...sections]
      .filter((region): region is { opener: number; range: TextRange } => region.range !== null)
      .sort((left, right) => left.opener - right.opener)
  }

  /** Everything after the first line of a block, keeping the line that closes it. */
  private blockBody(source: string, block: TextRange): TextRange | null {
    const firstBreak = source.indexOf('\n', block.start)
    const lastBreak = source.lastIndexOf('\n', block.end - 1)
    if (firstBreak < 0 || lastBreak <= firstBreak) {
      return null
    }
    return range(endOfLine(source, block.start), lastBreak)
  }

  /** From the end of a heading's line to the end of the last line before the next peer. */
  private sectionBody(
    tree: MarkdownTree,
    heading: MarkdownHeading,
    index: number,
  ): TextRange | null {
    const next = tree.headings
      .slice(index + 1)
      .find((candidate) => candidate.level <= heading.level)
    const from = endOfLine(tree.source, heading.range.end)
    const limit = next ? next.range.start : tree.source.length
    const to = trimTrailingBreaks(tree.source, from, limit)
    return to > from ? range(from, to) : null
  }
}

/** Offset of the end of the line holding an offset, terminator excluded. */
function endOfLine(source: string, offset: number): number {
  const newline = source.indexOf('\n', offset)
  const end = newline < 0 ? source.length : newline
  return end > offset && source[end - 1] === '\r' ? end - 1 : end
}

/** Moves an end back over the blank lines that separate a section from the next. */
function trimTrailingBreaks(source: string, from: number, end: number): number {
  let to = end
  while (to > from && /\s/u.test(source[to - 1] ?? '')) {
    to -= 1
  }
  return to
}
