import type { DocumentParser, VocabularyExtractor, VocabularyObservation } from '../contracts'

/**
 * Reads the vocabulary of a Markdown document: the languages of its code
 * blocks and the tags it uses.
 *
 * This is the editor's contribution to the workspace index: the knowledge of
 * what counts as vocabulary in Markdown stays here, while the counting,
 * storing, and querying of it belongs to whichever index the host installed.
 */
export class MarkdownVocabularyExtractor implements VocabularyExtractor {
  /**
   * Creates the extractor.
   *
   * @param parser - Produces the tree the vocabulary is read from.
   */
  public constructor(private readonly parser: DocumentParser) {}

  /** {@inheritDoc VocabularyExtractor.extract} */
  public extract(source: string): readonly VocabularyObservation[] {
    const tree = this.parser.parse(source)
    const languages = tree.codeBlocks
      .filter((block) => block.language.length > 0)
      .map<VocabularyObservation>((block) => ({ kind: 'language', term: block.language }))
    const tags = tree.tags.map<VocabularyObservation>((tag) => ({ kind: 'tag', term: tag.name }))
    return [...languages, ...tags]
  }
}
