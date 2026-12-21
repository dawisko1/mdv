import { range } from '@mdv/common'
import type { MarkdownTree, TextEdit } from '../model'

/** A task item: a list marker, then a box, then the space that makes it a task. */
const TASK = /^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[([ xX])\](?=[ \t])/u
/** The quote markers a line inside a quote starts with. */
const QUOTE_MARKERS = /^[ \t]*(?:>[ \t]?)+/u

/**
 * Ticks and unticks the boxes of task lists.
 *
 * A task is addressed by its position among the document's tasks, counting
 * from zero in source order — the one thing a rendered checkbox and the line
 * it came from both know. So the set counted here has to be the set the
 * preview renders as boxes: list items whose box is followed by a space,
 * inside a quote as well as outside one.
 */
export class TaskListService {
  /**
   * Computes the edit that flips one task.
   *
   * @param tree - Parsed document.
   * @param index - Position of the task among the document's tasks.
   * @returns The edit to apply, or `null` when there is no such task.
   */
  public toggle(tree: MarkdownTree, index: number): TextEdit | null {
    const box = this.boxes(tree)[index]
    if (box === undefined) {
      return null
    }
    const insert = tree.source[box] === ' ' ? 'x' : ' '
    return { insert, caret: box + 1, removals: [range(box, box + 1)] }
  }

  /** Offsets of the character inside every task box, in source order. */
  private boxes(tree: MarkdownTree): number[] {
    const found: number[] = []
    for (const block of tree.blocks) {
      if (block.kind === 'list-item') {
        const at = this.boxOnLine(tree.source, block.range.start)
        if (at !== null) {
          found.push(at)
        }
      } else if (block.kind === 'quote') {
        found.push(...this.boxesInQuote(tree.source, block.range.start, block.range.end))
      }
    }
    return found
  }

  /** The boxes of the task items written inside a quote. */
  private boxesInQuote(source: string, start: number, end: number): number[] {
    const found: number[] = []
    let line = start
    while (line < end) {
      const markers = QUOTE_MARKERS.exec(source.slice(line, lineEnd(source, line)))?.[0] ?? ''
      const at = this.boxOnLine(source, line + markers.length)
      if (at !== null) {
        found.push(at)
      }
      line = lineEnd(source, line) + 1
    }
    return found
  }

  /** The offset of the box character on a line, or null when the line is no task. */
  private boxOnLine(source: string, start: number): number | null {
    const task = TASK.exec(source.slice(start, lineEnd(source, start)))
    return task ? start + task[0].length - 2 : null
  }
}

/** Offset of the end of the line holding an offset. */
function lineEnd(source: string, offset: number): number {
  const newline = source.indexOf('\n', offset)
  return newline < 0 ? source.length : newline
}
