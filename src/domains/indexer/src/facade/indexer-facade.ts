import type { Observable } from '@xmled/common'
import type {
  IndexQuery,
  IndexStatus,
  IndexTerm,
  IndexedResource,
  ResourceId,
  ResourceIndexed,
} from '../model'
import type { IndexingService } from '../services/indexing-service'

/**
 * Single entry point of the indexing domain.
 *
 * Consumers ask questions of the corpus through this facade and nothing else;
 * whether the answers come from a scan, a cache, or a future background worker
 * is the domain's business.
 */
export class IndexerFacade {
  /**
   * Creates the facade.
   *
   * @param indexing - Service maintaining the index.
   */
  public constructor(private readonly indexing: IndexingService) {}

  /** Published whenever the entries of one resource change. */
  public get changes(): Observable<ResourceIndexed> {
    return this.indexing.changes
  }

  /**
   * Reads the whole corpus into the index.
   *
   * @returns The status once the scan has settled.
   */
  public scan(): Promise<IndexStatus> {
    return this.indexing.scan()
  }

  /**
   * Re-indexes a single resource from content the caller already holds.
   *
   * @param locator - Address the content was read from.
   * @param content - Current contents of the resource.
   * @returns The resource as the index now knows it.
   */
  public refresh(locator: string, content: string): IndexedResource {
    return this.indexing.refresh(locator, content)
  }

  /**
   * Drops a resource from the index.
   *
   * @param resourceId - Resource to forget.
   */
  public forget(resourceId: ResourceId): void {
    this.indexing.forget(resourceId)
  }

  /**
   * Reads the terms matching a query.
   *
   * @param query - Question to answer.
   * @returns The matching terms, most frequent first.
   */
  public terms(query: IndexQuery): readonly IndexTerm[] {
    return this.indexing.query(query)
  }

  /**
   * Reads the terms matching a query, without their counts.
   *
   * @param query - Question to answer.
   * @returns The matching terms as plain text, most frequent first.
   */
  public suggest(query: IndexQuery): readonly string[] {
    return this.indexing.query(query).map((found) => found.term)
  }

  /**
   * Reports what the index holds.
   *
   * @returns The current status.
   */
  public status(): IndexStatus {
    return this.indexing.status()
  }
}
