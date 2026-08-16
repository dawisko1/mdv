import { type Registry, token } from '@xmled/ioc'
import type { IndexContributor, IndexStore, ResourceSource } from './contracts'
import type { IndexerFacade } from './facade/indexer-facade'

/**
 * Abstractions the indexing domain publishes to the container.
 */
export const IndexerTokens = {
  /** Facade every consumer goes through. */
  Facade: token<IndexerFacade>('indexer.facade'),
  /** Corpus the index is built from. */
  Source: token<ResourceSource>('indexer.source'),
  /** Storage of the entries. */
  Store: token<IndexStore>('indexer.store'),
  /** Registry every extractor adds itself to. */
  Contributors: token<Registry<IndexContributor>>('indexer.contributors'),
} as const
