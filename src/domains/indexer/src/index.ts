/**
 * Indexing domain.
 *
 * Scans a corpus of resources, lets any number of contributors extract terms
 * from them, and answers queries over the result. The domain knows nothing
 * about Markdown, documents, or the workspace: what a resource holds is decided by
 * whoever registers a contributor, which is what allows the same index to
 * serve completion today and search tomorrow.
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: see the note in the storage domain's entry point.
export { IndexerFacade } from './facade/indexer-facade'
export * from './provider'

export { IndexingService } from './services/indexing-service'
export { InMemoryIndexStore } from './repositories/in-memory-index-store'
export {
  FileResourceSource,
  type FileResourceSourceOptions,
} from './repositories/file-resource-source'
