import type { IndexedResource } from './resource'

/**
 * What the user is looking for.
 */
export interface SearchQuery {
  /** Text, or a pattern when {@link SearchQuery.regex} is set. */
  readonly text: string
  /** True to distinguish `Guide` from `guide`. */
  readonly caseSensitive?: boolean
  /** True to require the match to stand alone rather than sit inside a word. */
  readonly wholeWord?: boolean
  /** True to read {@link SearchQuery.text} as a regular expression. */
  readonly regex?: boolean
  /**
   * Narrows the search to resources whose address contains this text.
   *
   * Deliberately a substring rather than a glob: a glob is a small language,
   * and a search box is not where a user wants to learn one.
   */
  readonly include?: string
  /** Largest number of matches to collect before giving up. */
  readonly limit?: number
}

/**
 * One occurrence inside one resource.
 */
export interface SearchMatch {
  /** Line the match starts on, counting from one. */
  readonly line: number
  /** Column the match starts at, counting from one. */
  readonly column: number
  /** Offset of the match in the resource. */
  readonly start: number
  /** Offset just past the match. */
  readonly end: number
  /** The whole line, so a result can be read without opening the file. */
  readonly preview: string
}

/**
 * Every occurrence found in one resource.
 */
export interface SearchHit {
  /** Resource the matches were found in. */
  readonly resource: IndexedResource
  /** Occurrences, in the order they appear. */
  readonly matches: readonly SearchMatch[]
}

/**
 * What a search found.
 */
export interface SearchOutcome {
  /** Resources with at least one match, in corpus order. */
  readonly hits: readonly SearchHit[]
  /** Total occurrences across every resource. */
  readonly matched: number
  /** True when the limit was reached and the search stopped early. */
  readonly truncated: boolean
}

/**
 * A resource whose *name* matched, rather than its contents.
 */
export interface FileHit {
  /** Resource that matched. */
  readonly resource: IndexedResource
  /** Where in the label the match begins, so the view can mark it. */
  readonly at: number
}

/**
 * One resource rewritten, ready for whoever is allowed to write it.
 *
 * The indexer reads the corpus and never writes to it: replacing text is a
 * storage intent, and issuing one is the edge's job. Handing back the finished
 * text keeps the matching in one place without giving this domain a way to
 * change a file (ADR 024).
 */
export interface ReplacementPlan {
  /** Resource the text belongs to. */
  readonly resource: IndexedResource
  /** Contents after every occurrence is replaced. */
  readonly contents: string
  /** How many occurrences were replaced. */
  readonly replaced: number
}

/**
 * What planning a replacement produced.
 *
 * The refusals matter as much as the plans: a resource too large to hold whole
 * cannot be given a whole new text, and saying nothing about it would leave the
 * user believing it had been changed (ADR 034).
 */
export interface ReplacementOutcome {
  /** One plan per resource that would change. */
  readonly plans: readonly ReplacementPlan[]
  /** Resources left alone because they could not be read whole. */
  readonly skipped: readonly IndexedResource[]
}

/** How many matches a search collects before stopping. */
export const DEFAULT_SEARCH_LIMIT = 500

/**
 * Reports whether a query asks for anything at all.
 *
 * @param query - Query to test.
 * @returns True when there is something to look for.
 */
export function isSearchable(query: SearchQuery): boolean {
  return query.text.trim().length > 0
}
