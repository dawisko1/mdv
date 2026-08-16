import { range, type TextRange } from '@xmled/common'
import type { SelfCloseEdit, XmlDocumentTree, XmlElement } from '../model'

/**
 * Turns an open tag into a self-closed one when the author types a slash.
 *
 * Typing `>` leaves `<item>|</item>` behind, and the author who then decides
 * the element is empty should not have to delete the closing tag by hand. The
 * refusals matter as much as the rewrite: a slash inside an attribute value is
 * a slash, and an element that already holds content is never collapsed,
 * because that would delete the content along with the tag.
 */
export class SelfClosingService {
  /**
   * Computes the rewrite a typed slash stands for.
   *
   * @param tree - Parsed document.
   * @param offset - Caret offset at which the slash was typed.
   * @returns The edit to apply, or `null` when the slash is just a slash.
   */
  public resolve(tree: XmlDocumentTree, offset: number): SelfCloseEdit | null {
    const element = this.openTagAt(tree, offset)
    if (!element || element.selfClosing) {
      return null
    }
    if (this.insideAttributeValue(element, offset)) {
      return null
    }
    if (!this.atEndOfOpenTag(tree.source, element, offset)) {
      return null
    }
    if (this.hasContent(element)) {
      return null
    }

    return {
      insert: '/>',
      caret: offset + 2,
      removals: this.removals(element, offset),
    }
  }

  /** Finds the element whose opening tag the caret sits inside. */
  private openTagAt(tree: XmlDocumentTree, offset: number): XmlElement | null {
    const inside = tree.elements.filter(
      (element) => offset > element.openTagRange.start && offset < element.openTagRange.end,
    )
    return inside.sort((left, right) => right.depth - left.depth)[0] ?? null
  }

  /** True when the caret sits between the quotes of an attribute value. */
  private insideAttributeValue(element: XmlElement, offset: number): boolean {
    return element.attributes.some(
      (attribute) =>
        attribute.valueRange !== undefined &&
        offset >= attribute.valueRange.start &&
        offset <= attribute.valueRange.end,
    )
  }

  /**
   * True when nothing but the closing bracket — or nothing at all, in a tag
   * still being typed — separates the caret from the end of the opening tag,
   * so the slash was typed exactly where `/>` belongs.
   */
  private atEndOfOpenTag(source: string, element: XmlElement, offset: number): boolean {
    const tail = source.slice(offset, element.openTagRange.end).trim()
    return tail === '>' || tail === ''
  }

  /** True when collapsing the element would discard markup or visible text. */
  private hasContent(element: XmlElement): boolean {
    return element.children.some((child) => child.kind !== 'text' || !child.blank)
  }

  /**
   * Lists what the rewrite deletes: the bracket the slash now precedes, and
   * the closing tag together with the blank text that led up to it.
   *
   * The first range is where the inserted `/>` goes, which is why it is
   * returned even when it is empty.
   */
  private removals(element: XmlElement, offset: number): readonly TextRange[] {
    const bracket = range(offset, Math.max(offset, element.openTagRange.end))
    if (!element.closeTagRange) {
      return [bracket]
    }
    return [bracket, range(element.openTagRange.end, element.closeTagRange.end)]
  }
}
