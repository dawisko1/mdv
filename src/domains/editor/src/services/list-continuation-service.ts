import { range } from '@mdv/common'
import type { MarkdownTree, TextEdit } from '../model'

const ITEM = /^([ \t]*)([-*+]|(\d{1,9})([.)]))([ \t]+)(\[[ xX]\][ \t]+)?/u
const QUOTE = /^([ \t]*(?:>[ \t]?)+)/u

/**
 * Decides what Enter means at the end of a list item or a quote line.
 *
 * In a list, Enter starts the next item — the next number for an ordered list,
 * an unticked box for a task list. Pressed on an item that holds nothing but
 * its marker, it ends the list instead, which is how every editor people are
 * used to behaves and the only way out of a list without reaching for the
 * mouse. Inside a code block Enter is always just Enter.
 */
export class ListContinuationService {
  /**
   * Computes the edit Enter stands for.
   *
   * @param tree - Parsed document.
   * @param offset - Caret offset at which Enter was pressed.
   * @returns The edit to apply, or `null` when Enter is just a line break.
   */
  public resolve(tree: MarkdownTree, offset: number): TextEdit | null {
    if (this.insideCode(tree, offset)) {
      return null
    }
    const source = tree.source
    const lineStart = source.lastIndexOf('\n', offset - 1) + 1
    const before = source.slice(lineStart, offset)
    const item = ITEM.exec(before)
    if (item) {
      return this.continueItem(item, source, lineStart, offset, before)
    }
    const quote = QUOTE.exec(before)
    if (quote) {
      return this.continueQuote(quote[1] ?? '', lineStart, offset, before)
    }
    return null
  }

  /** The next item of a list, or the end of the list after an empty item. */
  private continueItem(
    item: RegExpExecArray,
    source: string,
    lineStart: number,
    offset: number,
    before: string,
  ): TextEdit | null {
    const marker = item[0]
    if (before.length === marker.length) {
      // Only an item with nothing in it ends the list. With the caret just
      // after the marker of `- text`, Enter is an ordinary line break.
      return restOfLine(source, offset).trim().length === 0
        ? this.endBlock(lineStart, offset)
        : null
    }
    const indent = item[1] ?? ''
    const number = item[3]
    const bullet =
      number === undefined ? (item[2] ?? '-') : `${Number(number) + 1}${item[4] ?? '.'}`
    const task = item[6] === undefined ? '' : '[ ] '
    const insert = `\n${indent}${bullet}${item[5] ?? ' '}${task}`
    return { insert, caret: offset + insert.length, removals: [range(offset, offset)] }
  }

  /** The next line of a quote, or the end of the quote after an empty line. */
  private continueQuote(
    marker: string,
    lineStart: number,
    offset: number,
    before: string,
  ): TextEdit {
    if (before.length === marker.length) {
      return this.endBlock(lineStart, offset)
    }
    const insert = `\n${marker}`
    return { insert, caret: offset + insert.length, removals: [range(offset, offset)] }
  }

  /** Removes the marker of an empty item, leaving an empty line. */
  private endBlock(lineStart: number, offset: number): TextEdit {
    return { insert: '', caret: lineStart, removals: [range(lineStart, offset)] }
  }

  /** True when the caret sits between the fences of a code block. */
  private insideCode(tree: MarkdownTree, offset: number): boolean {
    return tree.codeBlocks.some(
      (block) => offset >= block.contentRange.start && offset <= block.contentRange.end,
    )
  }
}

/** What follows an offset on its line. */
function restOfLine(source: string, offset: number): string {
  const newline = source.indexOf('\n', offset)
  return source.slice(offset, newline < 0 ? source.length : newline)
}
