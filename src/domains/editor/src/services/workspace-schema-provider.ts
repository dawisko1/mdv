import type { DocumentSchema, SchemaProvider, VocabularyIndexPort } from '../contracts'
import type { DocumentId } from '../model'

/**
 * Vocabulary of the corpus, read from the installed index.
 */
export class IndexedVocabulary implements DocumentSchema {
  /**
   * Creates the view.
   *
   * @param index - Port the terms are read through.
   */
  public constructor(private readonly index: VocabularyIndexPort) {}

  /** {@inheritDoc DocumentSchema.languages} */
  public get languages(): readonly string[] {
    return this.index.terms('language')
  }

  /** {@inheritDoc DocumentSchema.tags} */
  public get tags(): readonly string[] {
    return this.index.terms('tag')
  }
}

/**
 * Two vocabularies read as one.
 *
 * Order matters: the corpus answers first because it is the larger and more
 * settled source, and the document being edited follows with whatever it alone
 * has seen. Duplicates are dropped, so a name known to both appears once.
 */
export class MergedVocabulary implements DocumentSchema {
  /**
   * Creates the merge.
   *
   * @param first - Vocabulary consulted first.
   * @param second - Vocabulary appended after it.
   */
  public constructor(
    private readonly first: DocumentSchema,
    private readonly second: DocumentSchema,
  ) {}

  /** {@inheritDoc DocumentSchema.languages} */
  public get languages(): readonly string[] {
    return unique(this.first.languages, this.second.languages)
  }

  /** {@inheritDoc DocumentSchema.tags} */
  public get tags(): readonly string[] {
    return unique(this.first.tags, this.second.tags)
  }
}

/**
 * The schema completion actually runs against.
 *
 * It is the whole workspace as the index knows it, widened by the vocabulary
 * of the documents open in this session — a tag typed a minute ago and never
 * saved still completes, which a corpus scan alone could not offer.
 */
export class WorkspaceSchemaProvider implements SchemaProvider {
  /**
   * Creates the provider.
   *
   * @param local - Vocabulary learned from the documents of this session.
   * @param index - Port the corpus vocabulary is read through.
   */
  public constructor(
    private readonly local: SchemaProvider,
    private readonly index: VocabularyIndexPort,
  ) {}

  /** {@inheritDoc SchemaProvider.schemaFor} */
  public schemaFor(documentId: DocumentId): DocumentSchema {
    return new MergedVocabulary(new IndexedVocabulary(this.index), this.local.schemaFor(documentId))
  }
}

/** Concatenates two lists, keeping the first occurrence of each term. */
function unique(first: readonly string[], second: readonly string[]): readonly string[] {
  return [...new Set([...first, ...second])]
}
