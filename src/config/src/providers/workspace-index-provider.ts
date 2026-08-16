import { EditorTokens } from '@xmled/editor'
import { IndexerTokens } from '@xmled/indexer'
import type { Container, MutableContainer, ServiceProvider } from '@xmled/ioc'
import { WorkspaceTokens } from '@xmled/workspace'
import { EditorVocabularyContributor, IndexedVocabularySource } from '../adapters/vocabulary-index'

/**
 * Joins the editor, the workspace, and the index.
 *
 * Each of the three domains is installed by its own provider and knows nothing
 * of the other two. This provider — part of the configuration layer, the only
 * layer allowed to know them all — states the three facts that make workspace
 * wide completion work: the index learns markup from the editor, completion
 * reads the index back, and saving a document refreshes what it contributed.
 */
export class WorkspaceIndexServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'workspace-index'

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(
      EditorTokens.VocabularyIndex,
      (c) => new IndexedVocabularySource(c.resolve(IndexerTokens.Facade)),
    )
  }

  /** {@inheritDoc @xmled/ioc#ServiceProvider.boot} */
  public boot(container: Container): void {
    container
      .resolve(IndexerTokens.Contributors)
      .add(new EditorVocabularyContributor(container.resolve(EditorTokens.Facade)))

    const indexer = container.resolve(IndexerTokens.Facade)
    container.resolve(WorkspaceTokens.Facade).saved.subscribe((event) => {
      indexer.refresh(event.path, event.content)
    })
  }
}
