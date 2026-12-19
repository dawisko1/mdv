import { range } from '@mdv/common'
import type { MarkdownTree, TextEdit } from '../model'

const TASK = /^[ \t]*(?:[-*+]|\d{1,9}[.)])[ \t]+\[([ xX])\]/u

/**
 * Ticks and unticks the boxes of task lists.
 *
 * A task is addressed by its position among the document's tasks, counting
 * from zero in source order — the one thing a rendered checkbox and the line
 * it came from both know.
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
    const items = tree.blocks.filter((block) => block.kind === 'list-item')
    let seen = 0
    for (const item of items) {
      const firstLine = tree.source.slice(item.range.start, lineEnd(tree.source, item.range.start))
      const task = TASK.exec(firstLine)
      if (!task) {
        continue
      }
      if (seen === index) {
        const box = item.range.start + task[0].length - 2
        const insert = task[1] === ' ' ? 'x' : ' '
        return { insert, caret: box + 1, removals: [range(box, box + 1)] }
      }
      seen += 1
    }
    return null
  }
}

/** Offset of the end of the line holding an offset. */
function lineEnd(source: string, offset: number): number {
  const newline = source.indexOf('\n', offset)
  return newline < 0 ? source.length : newline
}
