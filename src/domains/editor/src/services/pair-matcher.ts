import { containsOffset } from '@mdv/common'
import type { PairMatching } from '../contracts'
import type { MarkdownTree, PairMatch } from '../model'

/**
 * Pairs the opening and closing fence of the code block the caret sits on, so
 * the view can highlight both ends of it.
 *
 * Brackets are left to the view's own bracket matching; fences are the pair a
 * generic matcher cannot see, and the one whose far end is hardest to find in a
 * long document.
 */
export class PairMatcher implements PairMatching {
  /** {@inheritDoc PairMatching.match} */
  public match(tree: MarkdownTree, offset: number): PairMatch | null {
    for (const block of tree.codeBlocks) {
      if (!block.openRange || !block.closeRange) {
        continue
      }
      if (containsOffset(block.openRange, offset) || containsOffset(block.closeRange, offset)) {
        return {
          open: block.openRange,
          close: block.closeRange,
          name: block.language.length > 0 ? block.language : 'code',
        }
      }
    }
    return null
  }
}
