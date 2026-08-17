import type { IndexEntry, IndexQuery, IndexTerm, IndexedResource, ResourceId } from '../model'

/**
 * Supplies the corpus the index is built from.
 *
 * Implementations decide what a corpus is — a workspace folder, a table, an
 * API — which is the seam that keeps the domain free of any storage knowledge.
 */
export interface ResourceSource {
  /**
   * Enumerates every resource that should be indexed.
   *
   * @returns The resources, in no particular order.
   */
  list(): Promise<readonly IndexedResource[]>

  /**
   * Reads the contents of a resource.
   *
   * @param resource - Resource to read.
   * @returns The text handed to the contributors.
   */
  read(resource: IndexedResource): Promise<string>

  /**
   * Measures a resource without reading it.
   *
   * Optional: a corpus that cannot be measured has to be read whole. A source
   * that *can* lets the index bound what it takes from a very large resource
   * and lets search walk one in pieces instead of holding it (ADR 034).
   *
   * @param resource - Resource to measure.
   * @returns Its length in bytes.
   */
  measure?(resource: IndexedResource): Promise<number>

  /**
   * Reads part of a resource.
   *
   * Optional, for the same reason as {@link ResourceSource.measure}.
   *
   * @param resource - Resource to read.
   * @param start - Offset to read from, in bytes.
   * @param end - Offset to read to, exclusive.
   * @returns The text of that range.
   */
  readRange?(resource: IndexedResource, start: number, end: number): Promise<string>

  /**
   * Describes a resource from its address.
   *
   * Used when a single resource is re-indexed after an edit, where the caller
   * knows where the content came from but not how the source names it.
   *
   * @param locator - Address of the resource.
   * @returns The resource descriptor.
   */
  describe(locator: string): IndexedResource
}

/**
 * Extracts indexable terms from a resource.
 *
 * Contributors are collected in the container, so a domain can teach the index
 * about its own content without the index — or any other contributor —
 * knowing that domain exists.
 */
export interface IndexContributor {
  /** Stable identifier of the contributor. */
  readonly id: string

  /**
   * Reads one resource.
   *
   * @param resource - Resource being indexed.
   * @param content - Contents read from the source.
   * @returns The entries extracted from the content.
   */
  extract(resource: IndexedResource, content: string): readonly IndexEntry[]
}

/**
 * Storage of the index.
 *
 * Entries are always replaced a whole resource at a time, which is what keeps
 * the counts correct when a document is edited: the old contribution leaves
 * with the resource rather than lingering as a phantom term.
 */
export interface IndexStore {
  /**
   * Replaces everything a resource contributes.
   *
   * @param resourceId - Resource the entries belong to.
   * @param entries - Entries extracted from the resource.
   */
  replace(resourceId: ResourceId, entries: readonly IndexEntry[]): void

  /**
   * Drops everything a resource contributes.
   *
   * @param resourceId - Resource to forget.
   */
  remove(resourceId: ResourceId): void

  /**
   * Answers a query.
   *
   * @param query - Question to answer.
   * @returns The matching terms, most frequent first.
   */
  query(query: IndexQuery): readonly IndexTerm[]

  /**
   * Counts the resources currently held.
   *
   * @returns The number of resources with entries.
   */
  resources(): number

  /**
   * Counts the distinct terms currently held.
   *
   * @returns The number of terms across every kind.
   */
  terms(): number

  /**
   * Empties the index.
   *
   * A scan states what the corpus contains, so it replaces the index rather
   * than adding to it; otherwise a second workspace inherits the vocabulary of
   * the first.
   */
  clear(): void
}
