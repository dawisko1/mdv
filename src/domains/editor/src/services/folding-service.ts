import { type TextRange } from '@xmled/common'
import type { XmlDocumentTree, XmlElement } from '../model'

/**
 * Computes the regions of a document that can be collapsed.
 *
 * Folding is driven by the same tolerant tree the rest of the editor uses, so
 * a half-typed document still folds where it can, and the rule — hide the
 * children, keep both tags visible — is decided here rather than by whichever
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
  public foldableAt(tree: XmlDocumentTree, lineStart: number, lineEnd: number): TextRange | null {
    const candidates = tree.elements
      .filter((element) => this.opensOn(element, lineStart, lineEnd))
      .sort((left, right) => right.depth - left.depth)

    for (const element of candidates) {
      const region = this.regionOf(element)
      if (region) {
        return region
      }
    }
    return null
  }

  /**
   * Lists every foldable region of a document.
   *
   * @param tree - Parsed document.
   * @returns The collapsible ranges, in document order.
   */
  public regions(tree: XmlDocumentTree): TextRange[] {
    return tree.elements
      .map((element) => this.regionOf(element))
      .filter((region): region is TextRange => region !== null)
  }

  /** Tests whether an element's opening tag starts on the given line. */
  private opensOn(element: XmlElement, lineStart: number, lineEnd: number): boolean {
    return element.openTagRange.start >= lineStart && element.openTagRange.start <= lineEnd
  }

  /**
   * Computes what is hidden when an element folds.
   *
   * Everything between the end of the opening tag and the start of the closing
   * one, and only when that spans more than a line's worth of content — there
   * is nothing to gain from collapsing `<title>Hello</title>`.
   */
  private regionOf(element: XmlElement): TextRange | null {
    if (element.selfClosing || !element.closeTagRange) {
      return null
    }
    const from = element.openTagRange.end
    const to = element.closeTagRange.start
    return to > from ? { start: from, end: to } : null
  }
}
