import type { ResourceId } from './resource'

/**
 * A single indexed observation.
 *
 * Entries are deliberately untyped beyond these four fields. A contributor
 * decides what a `kind` means — an element name, a heading, a word — and the
 * index stays out of it, counting occurrences and answering queries.
 */
export interface IndexEntry {
  /** Family the term belongs to, chosen by the contributor. */
  readonly kind: string
  /** Indexed text. */
  readonly term: string
  /** Scope the term was observed in, if the contributor tracks one. */
  readonly context?: string
  /** Occurrences carried by this entry, defaulting to one. */
  readonly weight?: number
}

/**
 * A question asked of the index.
 */
export interface IndexQuery {
  /** Family of terms to read. */
  readonly kind: string
  /** Restricts the answer to terms observed in this scope. */
  readonly context?: string
  /** Restricts the answer to terms starting with this text. */
  readonly prefix?: string
  /** Caps the number of terms returned. */
  readonly limit?: number
}

/**
 * A term of the index together with how often it was seen.
 */
export interface IndexTerm {
  /** Indexed text. */
  readonly term: string
  /** Total occurrences across the corpus. */
  readonly occurrences: number
}

/**
 * Published whenever the entries of one resource are replaced or dropped.
 */
export interface ResourceIndexed {
  /** Resource whose entries changed. */
  readonly resourceId: ResourceId
  /** Number of entries the resource now contributes. */
  readonly entries: number
}
