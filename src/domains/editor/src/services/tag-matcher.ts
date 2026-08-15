import { containsOffset } from '@xmled/common'
import type { TagMatching } from '../contracts'
import type { TagMatch, XmlDocumentTree, XmlElement } from '../model'

/**
 * Pairs the opening and closing tag around the caret so the view can highlight
 * both ends of the element being edited.
 */
export class TagMatcher implements TagMatching {
  /** {@inheritDoc TagMatching.match} */
  public match(tree: XmlDocumentTree, offset: number): TagMatch | null {
    const element = this.innermostTagAt(tree.elements, offset)
    if (!element?.closeNameRange) {
      return null
    }
    return { open: element.nameRange, close: element.closeNameRange, name: element.name }
  }

  /** Finds the deepest element whose opening or closing tag covers the caret. */
  private innermostTagAt(elements: readonly XmlElement[], offset: number): XmlElement | null {
    let best: XmlElement | null = null
    for (const element of elements) {
      const inOpen = containsOffset(element.openTagRange, offset)
      const inClose = element.closeTagRange ? containsOffset(element.closeTagRange, offset) : false
      if ((inOpen || inClose) && (!best || element.depth >= best.depth)) {
        best = element
      }
    }
    return best
  }
}
