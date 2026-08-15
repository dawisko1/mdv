import { byFrequency, increment } from '@xmled/common'
import type { DocumentSchema } from '../contracts'
import type { XmlDocumentTree, XmlElement, XmlNode } from '../model'

/**
 * Vocabulary learned from the documents themselves.
 *
 * The product has no external schema: completion is driven by what the corpus
 * already contains, which keeps suggestions relevant to the user's own markup.
 */
export class SchemaIndex implements DocumentSchema {
  private readonly elementCounts = new Map<string, number>()

  private readonly childCounts = new Map<string, Map<string, number>>()

  private readonly attributeCounts = new Map<string, Map<string, number>>()

  private readonly valueCounts = new Map<string, Map<string, number>>()

  /**
   * Builds an index from a corpus.
   *
   * @param trees - Parsed documents to learn from.
   * @returns The populated index.
   */
  public static fromTrees(trees: readonly XmlDocumentTree[]): SchemaIndex {
    const index = new SchemaIndex()
    for (const tree of trees) {
      index.learn(tree)
    }
    return index
  }

  /**
   * Adds the vocabulary of one document to the index.
   *
   * @param tree - Parsed document to learn from.
   */
  public learn(tree: XmlDocumentTree): void {
    this.visit(tree.roots, null)
  }

  /** {@inheritDoc DocumentSchema.elements} */
  public get elements(): readonly string[] {
    return byFrequency(this.elementCounts)
  }

  /** {@inheritDoc DocumentSchema.childrenOf} */
  public childrenOf(parent: string): readonly string[] {
    return byFrequency(this.childCounts.get(parent) ?? new Map())
  }

  /** {@inheritDoc DocumentSchema.attributesOf} */
  public attributesOf(element: string): readonly string[] {
    return byFrequency(this.attributeCounts.get(element) ?? new Map())
  }

  /** {@inheritDoc DocumentSchema.valuesOf} */
  public valuesOf(element: string, attribute: string): readonly string[] {
    return byFrequency(this.valueCounts.get(`${element}@${attribute}`) ?? new Map())
  }

  /** Walks the tree, counting every element, attribute, and value it meets. */
  private visit(nodes: readonly XmlNode[], parent: string | null): void {
    for (const node of nodes) {
      if (node.kind !== 'element') {
        continue
      }
      this.record(node, parent)
      this.visit(node.children, node.name)
    }
  }

  /** Records the occurrences carried by one element. */
  private record(element: XmlElement, parent: string | null): void {
    increment(this.elementCounts, element.name)
    if (parent) {
      increment(bucket(this.childCounts, parent), element.name)
    }
    for (const attribute of element.attributes) {
      increment(bucket(this.attributeCounts, element.name), attribute.name)
      if (attribute.value.length > 0) {
        increment(bucket(this.valueCounts, `${element.name}@${attribute.name}`), attribute.value)
      }
    }
  }
}

/** Reads, creating on demand, the counter-map stored under a key. */
function bucket(counters: Map<string, Map<string, number>>, key: string): Map<string, number> {
  const existing = counters.get(key)
  if (existing) {
    return existing
  }
  const created = new Map<string, number>()
  counters.set(key, created)
  return created
}
