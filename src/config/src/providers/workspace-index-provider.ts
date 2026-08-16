import { EditorTokens } from '@xmled/editor'
import { Events, EventTokens } from '@xmled/events'
import { IndexerTokens, type IndexerFacade } from '@xmled/indexer'
import { StorageTokens } from '@xmled/storage'
import type { Container, MutableContainer, ServiceProvider } from '@xmled/ioc'
import { WorkspaceTokens } from '@xmled/workspace'
import { EditorVocabularyContributor, IndexedVocabularySource } from '../adapters/vocabulary-index'

/** Reads a newly created file back and teaches the index about it. */
async function refreshFromStorage(
  container: Container,
  indexer: IndexerFacade,
  path: string,
): Promise<void> {
  const storage = container.resolve(StorageTokens.Facade)
  indexer.refresh(path, await storage.read(path))
}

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

    const events = container.resolve(EventTokens.Bus)
    const indexer = container.resolve(IndexerTokens.Facade)

    // The workspace announces a save; this is the one place that turns it into
    // an announcement everything else can hear (ADR 027).
    container.resolve(WorkspaceTokens.Facade).saved.subscribe((saved) => {
      events.publish(Events.DocumentSaved, {
        documentId: saved.documentId,
        path: saved.path,
        content: saved.content,
      })
    })

    events.subscribe(Events.DocumentSaved, ({ path, content }) => {
      indexer.refresh(path, content)
    })
    // A file that appears without passing through the editor still belongs in
    // the corpus: created from the file tree, or by resolving a broken link.
    // Returned rather than discarded: handing the promise back puts a read that
    // fails inside the bus's failure boundary instead of leaving an unhandled
    // rejection behind.
    events.subscribe(Events.NodeCreated, async ({ node }) => {
      if (node.kind === 'file') {
        await refreshFromStorage(container, indexer, node.path)
      }
    })
    events.subscribe(Events.NodeRemoved, ({ path }) => {
      indexer.forget(path)
    })
  }
}
