import { collapseWhitespace } from '@xmled/common'
import type { OutlineBuilder } from '../contracts'
import type { OutlineNode, XmlDocumentTree, XmlElement, XmlNode } from '../model'

const DETAIL_ATTRIBUTES = ['id', 'name', 'title', 'to']
const DETAIL_LENGTH = 48

/**
 * Projects a parsed document onto the tree view model.
 */
export class OutlineService implements OutlineBuilder {
  /** {@inheritDoc OutlineBuilder.build} */
  public build(tree: XmlDocumentTree): readonly OutlineNode[] {
    return this.buildNodes(tree.roots, '0')
  }

  /** Maps a list of sibling nodes onto outline nodes. */
  private buildNodes(nodes: readonly XmlNode[], path: string): OutlineNode[] {
    return nodes
      .filter((node): node is XmlElement => node.kind === 'element')
      .map((element, index) => this.buildNode(element, `${path}.${index}`))
  }

  /** Maps one element onto an outline node. */
  private buildNode(element: XmlElement, path: string): OutlineNode {
    return {
      id: path,
      name: element.name,
      detail: this.detailOf(element),
      range: element.range,
      selectionOffset: element.nameRange.start,
      children: this.buildNodes(element.children, path),
    }
  }

  /** Summarizes an element by a naming attribute or its first text child. */
  private detailOf(element: XmlElement): string {
    for (const candidate of DETAIL_ATTRIBUTES) {
      const attribute = element.attributes.find((item) => item.name === candidate)
      if (attribute && attribute.value.length > 0) {
        return truncate(attribute.value)
      }
    }
    const text = element.children.find((child) => child.kind === 'text' && !child.blank)
    return text && text.kind === 'text' ? truncate(collapseWhitespace(text.text)) : ''
  }
}

/** Shortens a label to the outline width. */
function truncate(value: string): string {
  return value.length <= DETAIL_LENGTH ? value : `${value.slice(0, DETAIL_LENGTH - 1)}…`
}
