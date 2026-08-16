/**
 * Identifier of a resource inside the index.
 */
export type ResourceId = string

/**
 * One member of the indexed corpus.
 *
 * The domain never opens a resource itself: the locator is opaque here and
 * only means something to the {@link ResourceSource} that produced it, which
 * is what lets the same index run over files, database rows, or remote
 * documents.
 */
export interface IndexedResource {
  /** Stable identifier of the resource. */
  readonly id: ResourceId
  /** Address the source uses to read the resource back. */
  readonly locator: string
  /** Name shown when the index is presented to a person. */
  readonly label: string
}
