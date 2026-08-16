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

  /** {@inheritDoc DocumentSchema.elements} */
  public get elements(): readonly string[] {
    return this.index.terms('element')
  }

  /** {@inheritDoc DocumentSchema.childrenOf} */
  public childrenOf(parent: string): readonly string[] {
    return this.index.terms('child', parent)
  }

  /** {@inheritDoc DocumentSchema.attributesOf} */
  public attributesOf(element: string): readonly string[] {
    return this.index.terms('attribute', element)
  }

  /** {@inheritDoc DocumentSchema.valuesOf} */
  public valuesOf(element: string, attribute: string): readonly string[] {
    return this.index.terms('value', `${element}@${attribute}`)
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

  /** {@inheritDoc DocumentSchema.elements} */
  public get elements(): readonly string[] {
    return unique(this.first.elements, this.second.elements)
  }

  /** {@inheritDoc DocumentSchema.childrenOf} */
  public childrenOf(parent: string): readonly string[] {
    return unique(this.first.childrenOf(parent), this.second.childrenOf(parent))
  }

  /** {@inheritDoc DocumentSchema.attributesOf} */
  public attributesOf(element: string): readonly string[] {
    return unique(this.first.attributesOf(element), this.second.attributesOf(element))
  }

  /** {@inheritDoc DocumentSchema.valuesOf} */
  public valuesOf(element: string, attribute: string): readonly string[] {
    return unique(this.first.valuesOf(element, attribute), this.second.valuesOf(element, attribute))
  }
}

/**
 * The schema completion actually runs against.
 *
 * It is the whole workspace as the index knows it, widened by the vocabulary
 * of the documents open in this session — markup typed a minute ago and never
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
