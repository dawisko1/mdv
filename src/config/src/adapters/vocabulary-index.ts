import type { EditorFacade, VocabularyIndexPort, VocabularyKind } from '@xmled/editor'
import type { IndexContributor, IndexEntry, IndexedResource, IndexerFacade } from '@xmled/indexer'

/**
 * Namespace the editor's observations occupy in the shared index.
 *
 * The index is generic and will one day hold more than markup, so every kind
 * it is taught carries the name of whoever taught it.
 */
const VOCABULARY_NAMESPACE = 'xml'

/** How many terms a completion list is ever willing to show. */
const TERM_LIMIT = 200

/**
 * Teaches the index the markup vocabulary of every document it scans.
 *
 * The editor knows what XML vocabulary is; the index knows how to count and
 * query it. Neither imports the other — this adapter, owned by the
 * configuration layer, is the only thing that knows both exist.
 */
export class EditorVocabularyContributor implements IndexContributor {
  /** {@inheritDoc @xmled/indexer#IndexContributor.id} */
  public readonly id = 'editor.vocabulary'

  /**
   * Creates the adapter.
   *
   * @param editor - Facade of the editing domain.
   */
  public constructor(private readonly editor: EditorFacade) {}

  /** {@inheritDoc @xmled/indexer#IndexContributor.extract} */
  public extract(_resource: IndexedResource, content: string): readonly IndexEntry[] {
    return this.editor.vocabularyOf(content).map((observation) => ({
      kind: kindOf(observation.kind),
      term: observation.term,
      ...(observation.context === undefined ? {} : { context: observation.context }),
    }))
  }
}

/**
 * Lets completion read the vocabulary of the whole corpus.
 *
 * This is the other half of the bridge: the editor asks for terms through the
 * port it declared, and the answer comes from the index built over every
 * document of the workspace rather than from the open file alone.
 */
export class IndexedVocabularySource implements VocabularyIndexPort {
  /**
   * Creates the adapter.
   *
   * @param indexer - Facade of the indexing domain.
   */
  public constructor(private readonly indexer: IndexerFacade) {}

  /** {@inheritDoc @xmled/editor#VocabularyIndexPort.terms} */
  public terms(kind: VocabularyKind, context?: string): readonly string[] {
    return this.indexer.suggest({
      kind: kindOf(kind),
      limit: TERM_LIMIT,
      ...(context === undefined ? {} : { context }),
    })
  }
}

/** Maps an editor vocabulary kind onto its namespaced index kind. */
function kindOf(kind: VocabularyKind): string {
  return `${VOCABULARY_NAMESPACE}.${kind}`
}
