import type { OutlineBuilder } from '../contracts'
import type { MarkdownHeading, MarkdownTree, OutlineNode } from '../model'

/**
 * Projects a parsed document onto the tree view model: its headings, nested
 * by level.
 *
 * A heading that skips a level nests under the nearest heading above it that
 * is shallower, which is how a reader takes it too; the skip itself is
 * reported by the parser rather than repaired here.
 */
export class OutlineService implements OutlineBuilder {
  /** {@inheritDoc OutlineBuilder.build} */
  public build(tree: MarkdownTree): readonly OutlineNode[] {
    const roots: MutableNode[] = []
    const open: MutableNode[] = []
    tree.headings.forEach((heading, index) => {
      const node = toNode(heading, index)
      while (open.length > 0 && (open.at(-1)?.level ?? 0) >= heading.level) {
        open.pop()
      }
      const parent = open.at(-1)
      if (parent) {
        parent.children.push(node)
      } else {
        roots.push(node)
      }
      open.push(node)
    })
    return roots.map(freeze)
  }
}

/** An outline node while it is still being assembled. */
interface MutableNode {
  readonly id: string
  readonly level: number
  readonly heading: MarkdownHeading
  readonly children: MutableNode[]
}

/** Starts a node for a heading. */
function toNode(heading: MarkdownHeading, index: number): MutableNode {
  return { id: `h${index}`, level: heading.level, heading, children: [] }
}

/** Turns an assembled node into the value the view receives. */
function freeze(node: MutableNode): OutlineNode {
  return {
    id: node.id,
    name: node.heading.text.length > 0 ? node.heading.text : '(untitled)',
    detail: `H${node.level}`,
    range: node.heading.range,
    selectionOffset: node.heading.textRange.start,
    children: node.children.map(freeze),
  }
}
