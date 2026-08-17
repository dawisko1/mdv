import { Emitter, type Observable } from '@xmled/common'
import type { Registry } from '@xmled/ioc'
import type { IndexContributor, IndexStore, ResourceSource } from '../contracts'
import type {
  IndexQuery,
  IndexStatus,
  IndexTerm,
  IndexedResource,
  ResourceId,
  ResourceIndexed,
} from '../model'

/**
 * Builds and maintains the index.
 *
 * A scan is a whole-corpus read; everything after it is incremental, one
 * resource at a time, because the editor re-indexes a document on every save
 * and re-reading the workspace for that would be absurd.
 */
export class IndexingService {
  private readonly changed = new Emitter<ResourceIndexed>()

  private running: Promise<IndexStatus> | null = null

  private lastScan: number | null = null

  private failed = 0

  /**
   * Creates the service.
   *
   * @param source - Corpus to read.
   * @param store - Storage of the entries.
   * @param contributors - Registry populated by the service providers.
   */
  public constructor(
    private readonly source: ResourceSource,
    private readonly store: IndexStore,
    private readonly contributors: Registry<IndexContributor>,
  ) {}

  /** Published whenever the entries of one resource change. */
  public get changes(): Observable<ResourceIndexed> {
    return this.changed
  }

  /**
   * Reads the whole corpus into the index.
   *
   * Concurrent callers join the scan already in flight rather than starting a
   * second pass over the same corpus.
   *
   * @returns The status once the scan has settled.
   */
  public scan(): Promise<IndexStatus> {
    this.running ??= this.runScan().finally(() => {
      this.running = null
    })
    return this.running
  }

  /**
   * Re-indexes a single resource from content the caller already holds.
   *
   * @param locator - Address the content was read from.
   * @param content - Current contents of the resource.
   * @returns The resource as the index now knows it.
   */
  public refresh(locator: string, content: string): IndexedResource {
    const resource = this.source.describe(locator)
    this.apply(resource, content)
    return resource
  }

  /**
   * Drops a resource from the index.
   *
   * @param resourceId - Resource to forget.
   */
  public forget(resourceId: ResourceId): void {
    this.store.remove(resourceId)
    this.changed.emit({ resourceId, entries: 0 })
  }

  /**
   * Answers a query.
   *
   * @param query - Question to answer.
   * @returns The matching terms, most frequent first.
   */
  public query(query: IndexQuery): readonly IndexTerm[] {
    return this.store.query(query)
  }

  /**
   * Reports what the index holds.
   *
   * @returns The current status.
   */
  public status(): IndexStatus {
    return {
      resources: this.store.resources(),
      terms: this.store.terms(),
      scanning: this.running !== null,
      lastScan: this.lastScan,
      failed: this.failed,
    }
  }

  /** Reads every resource of the corpus, tolerating the ones that fail. */
  private async runScan(): Promise<IndexStatus> {
    const resources = await this.source.list()
    // Listed before clearing, so a source that fails leaves the corpus that
    // already worked rather than an empty one.
    this.store.clear()
    this.failed = 0
    for (const resource of resources) {
      await this.ingest(resource)
    }
    this.lastScan = resources.length
    return this.status()
  }

  /**
   * Reads one resource into the index.
   *
   * A resource that cannot be read is counted and skipped: a single unreadable
   * file must not cost the user the rest of the workspace's vocabulary.
   */
  private async ingest(resource: IndexedResource): Promise<void> {
    try {
      this.apply(resource, await this.source.read(resource))
    } catch {
      this.failed += 1
    }
  }

  /** Replaces the entries of a resource and announces the change. */
  private apply(resource: IndexedResource, content: string): void {
    const entries = this.contributors
      .all()
      .flatMap((contributor) => contributor.extract(resource, content))
    this.store.replace(resource.id, entries)
    this.changed.emit({ resourceId: resource.id, entries: entries.length })
  }
}
