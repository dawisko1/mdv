import { CoreTokens, Registry, type MutableContainer, type ServiceProvider } from '@xmled/ioc'
import type { WorkspaceRootPort } from '@xmled/common'
import type { IndexContributor } from './contracts'
import { IndexerFacade } from './facade/indexer-facade'
import { FileResourceSource } from './repositories/file-resource-source'
import { InMemoryIndexStore } from './repositories/in-memory-index-store'
import { IndexingService } from './services/indexing-service'
import { IndexerTokens } from './tokens'

/**
 * Settings the host application gives the indexing domain.
 */
export interface IndexerProviderOptions {
  /**
   * Workspace the default file corpus starts from.
   *
   * A port rather than a path so the corpus follows a folder opened later.
   */
  readonly root: string | WorkspaceRootPort
  /** Extensions taken into the corpus, lower-cased and dotted. */
  readonly extensions?: readonly string[]
}

const DEFAULT_EXTENSIONS = ['.xml']

/**
 * Registers the indexing domain in the container.
 *
 * This is the only file naming a concrete indexing service. The corpus is
 * bound to files by default and can be replaced wholesale — a host with no
 * file system binds its own source over {@link IndexerTokens.Source} and the
 * rest of the domain never notices.
 */
export class IndexerServiceProvider implements ServiceProvider {
  /** {@inheritDoc ServiceProvider.name} */
  public readonly name = 'indexer'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: IndexerProviderOptions) {}

  /** {@inheritDoc ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(IndexerTokens.Contributors, () => new Registry<IndexContributor>())
    container.singleton(IndexerTokens.Store, () => new InMemoryIndexStore())
    container.singleton(
      IndexerTokens.Source,
      (c) =>
        new FileResourceSource(c.resolve(CoreTokens.FileSystem), {
          root: this.options.root,
          extensions: this.options.extensions ?? DEFAULT_EXTENSIONS,
        }),
    )
    container.singleton(
      IndexerTokens.Facade,
      (c) =>
        new IndexerFacade(
          new IndexingService(
            c.resolve(IndexerTokens.Source),
            c.resolve(IndexerTokens.Store),
            c.resolve(IndexerTokens.Contributors),
          ),
        ),
    )
  }
}
