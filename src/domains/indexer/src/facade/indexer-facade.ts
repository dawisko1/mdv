import type { Observable } from '@xmled/common'
import type {
  FileHit,
  IndexQuery,
  IndexStatus,
  IndexTerm,
  IndexedResource,
  ReplacementOutcome,
  ResourceId,
  ResourceIndexed,
  SearchOutcome,
  SearchQuery,
} from '../model'
import type { IndexingService } from '../services/indexing-service'
import type { SearchService } from '../services/search-service'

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
   * @param searching - Service finding text across the corpus.
   */
  public constructor(
    private readonly indexing: IndexingService,
    private readonly searching: SearchService,
  ) {}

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

  /**
   * Finds text across the corpus.
   *
   * @param query - What to look for, and where.
   * @returns The resources that matched, with the position of each occurrence.
   */
  public search(query: SearchQuery): Promise<SearchOutcome> {
    return this.searching.search(query)
  }

  /**
   * Finds resources by name rather than by contents.
   *
   * @param query - Text to look for in the name.
   * @returns The resources that matched, best match first.
   */
  public searchFiles(query: SearchQuery): Promise<readonly FileHit[]> {
    return this.searching.searchFiles(query)
  }

  /**
   * Works out what the corpus would look like with every occurrence replaced.
   *
   * Nothing is written: this domain reads the corpus, and storing the result is
   * a storage intent the caller issues (ADR 024).
   *
   * @param query - What to look for.
   * @param replacement - Text to put in its place.
   * @returns One plan per resource that would change, plus any refused as
   * too large to be given a whole new text.
   */
  public planReplacement(query: SearchQuery, replacement: string): Promise<ReplacementOutcome> {
    return this.searching.planReplacement(query, replacement)
  }
}
