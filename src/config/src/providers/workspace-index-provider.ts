import { EditorTokens } from '@xmled/editor'
import { Events, EventTokens, type EventBus } from '@xmled/events'
import { IndexerTokens, type IndexerFacade } from '@xmled/indexer'
import { StorageTokens } from '@xmled/storage'
import type { Container, MutableContainer, ServiceContainer, ServiceProvider } from '@xmled/ioc'
import { WorkspaceTokens } from '@xmled/workspace'
import type { OpenWorkspaceRoot } from '../adapters/open-workspace-root'
import { EditorVocabularyContributor, IndexedVocabularySource } from '../adapters/vocabulary-index'
import { indexWorkspaceGraph } from '../indexing'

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

  /**
   * Creates the provider.
   *
   * @param root - Holder every consumer reads the open workspace from, moved
   * here when a folder is opened.
   */
  public constructor(private readonly root: OpenWorkspaceRoot) {}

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
    this.followTheOpenFolder(container as ServiceContainer, events)
  }

  /**
   * Moves every index onto a newly opened workspace.
   *
   * Opening a folder used to change the file tree and nothing else: the graph
   * and the vocabulary kept describing the folder before it, so the two
   * workspaces appeared as one and neither could be seen on its own.
   *
   * @param container - Booted container, the only layer knowing all of them.
   * @param events - Bus the storage domain announces the open folder on.
   */
  private followTheOpenFolder(container: ServiceContainer, events: EventBus): void {
    events.subscribe(Events.RootOpened, async ({ path }) => {
      this.root.moveTo(path)
      await indexWorkspaceGraph(container, path)
      events.publish(Events.WorkspaceIndexed, { root: path })
    })
  }
}
