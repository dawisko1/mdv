import { byFrequency, increment } from '@mdv/common'
import type { DocumentSchema } from '../contracts'
import type { MarkdownTree } from '../model'

/**
 * Vocabulary learned from the documents themselves.
 *
 * The product has no external schema: completion is driven by what the corpus
 * already contains — the languages its code blocks are written in and the tags
 * it uses — which keeps suggestions relevant to the user's own notes.
 */
export class SchemaIndex implements DocumentSchema {
  private readonly languageCounts = new Map<string, number>()

  private readonly tagCounts = new Map<string, number>()

  /**
   * Builds an index from a corpus.
   *
   * @param trees - Parsed documents to learn from.
   * @returns The populated index.
   */
  public static fromTrees(trees: readonly MarkdownTree[]): SchemaIndex {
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
  public learn(tree: MarkdownTree): void {
    for (const block of tree.codeBlocks) {
      if (block.language.length > 0) {
        increment(this.languageCounts, block.language)
      }
    }
    for (const tag of tree.tags) {
      increment(this.tagCounts, tag.name)
    }
  }

  /** {@inheritDoc DocumentSchema.languages} */
  public get languages(): readonly string[] {
    return byFrequency(this.languageCounts)
  }

  /** {@inheritDoc DocumentSchema.tags} */
  public get tags(): readonly string[] {
    return byFrequency(this.tagCounts)
  }
}
