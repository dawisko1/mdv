import {
  asFlag,
  asText,
  CoreTokens,
  Registry,
  type MutableContainer,
  type ServiceProvider,
} from '@mdv/ioc'
import type { WorkspaceRootPort } from '@mdv/common'
import type { IndexContributor } from './contracts'
import { IndexerFacade } from './facade/indexer-facade'
import { FileResourceSource } from './repositories/file-resource-source'
import { InMemoryIndexStore } from './repositories/in-memory-index-store'
import { IndexingService } from './services/indexing-service'
import { SearchService } from './services/search-service'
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

const DEFAULT_EXTENSIONS = ['.md', '.markdown']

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
          new SearchService(c.resolve(IndexerTokens.Source)),
        ),
    )
    this.offerCapabilities(container)
  }

  /**
   * States what this domain can be asked to do.
   *
   * Declared by the domain that owns the intents rather than listed centrally,
   * so a host without a corpus offers none of it (ADR 033).
   */
  private offerCapabilities(container: MutableContainer): void {
    const indexer = (): IndexerFacade => container.resolve(IndexerTokens.Facade)

    container.capability({
      id: 'search.text',
      summary: 'Finds text across every document of the workspace.',
      inputs: [
        { name: 'text', summary: 'What to look for', type: 'string', required: true },
        { name: 'include', summary: 'Only paths containing this text', type: 'string' },
        { name: 'caseSensitive', summary: 'Distinguish upper from lower case', type: 'boolean' },
        { name: 'wholeWord', summary: 'Match whole words only', type: 'boolean' },
        { name: 'regex', summary: 'Read the text as a regular expression', type: 'boolean' },
      ],
      invoke: async (input) =>
        indexer().search({
          text: asText(input.text),
          include: asText(input.include),
          caseSensitive: asFlag(input.caseSensitive),
          wholeWord: asFlag(input.wholeWord),
          regex: asFlag(input.regex),
        }),
    })
    container.capability({
      id: 'search.files',
      summary: 'Finds documents by name.',
      inputs: [{ name: 'text', summary: 'Part of the file name', type: 'string', required: true }],
      invoke: async (input) => indexer().searchFiles({ text: asText(input.text) }),
    })
    container.capability({
      id: 'search.planReplacement',
      summary: 'Works out what each document would look like with a replacement applied.',
      inputs: [
        { name: 'text', summary: 'What to look for', type: 'string', required: true },
        {
          name: 'replacement',
          summary: 'What to put in its place',
          type: 'string',
          required: true,
        },
        { name: 'include', summary: 'Only paths containing this text', type: 'string' },
      ],
      invoke: async (input) =>
        indexer().planReplacement(
          { text: asText(input.text), include: asText(input.include) },
          asText(input.replacement),
        ),
    })
  }
}
