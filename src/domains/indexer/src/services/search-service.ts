import type { ResourceSource } from '../contracts'
import {
  DEFAULT_SEARCH_LIMIT,
  isSearchable,
  type FileHit,
  type IndexedResource,
  type ReplacementOutcome,
  type ReplacementPlan,
  type SearchHit,
  type SearchMatch,
  type SearchOutcome,
  type SearchQuery,
} from '../model'

/** An outcome with nothing in it, returned rather than a null. */
const NOTHING: SearchOutcome = { hits: [], matched: 0, truncated: false }

/**
 * Beyond this many bytes a resource is searched a chunk at a time.
 *
 * The alternative is holding it, which for a very large document is what the
 * windowing exists to avoid — and searching only the part that happens to fit
 * would answer the wrong question in silence (ADR 034).
 */
const CHUNKED_ABOVE_BYTES = 4 * 1024 * 1024

/** How much is read per chunk when walking a large resource. */
const CHUNK_BYTES = 1024 * 1024

/**
 * How much each chunk repeats of the one before.
 *
 * A match lying across a boundary belongs to neither chunk; overlapping by more
 * than any plausible query means it is found in one of them.
 */
const CHUNK_OVERLAP_BYTES = 4 * 1024

/**
 * Finds text across the whole corpus.
 *
 * It reads through {@link ResourceSource} like everything else in this domain,
 * so searching a workspace folder, a database or an API is the same code with
 * a different binding. It never writes: replacing text is a storage intent,
 * and this service hands back the rewritten text for the edge to store.
 */
export class SearchService {
  /**
   * Creates the service.
   *
   * @param source - Corpus the search reads.
   */
  public constructor(private readonly source: ResourceSource) {}

  /**
   * Finds every occurrence of a query in the corpus.
   *
   * @param query - What to look for, and where.
   * @returns The resources that matched, with the position of each occurrence.
   */
  public async search(query: SearchQuery): Promise<SearchOutcome> {
    if (!isSearchable(query)) {
      return NOTHING
    }
    const pattern = patternFor(query)
    if (!pattern) {
      return NOTHING
    }
    const limit = query.limit ?? DEFAULT_SEARCH_LIMIT
    const hits: SearchHit[] = []
    let matched = 0

    for (const resource of await this.scope(query)) {
      if (matched >= limit) {
        // Resources left unread: whatever is in them was never counted.
        return { hits, matched, truncated: true }
      }
      const found = await this.scan(resource, pattern, limit - matched)
      if (found.matches.length > 0) {
        hits.push({ resource, matches: found.matches })
        matched += found.matches.length
      }
      if (found.more) {
        return { hits, matched, truncated: true }
      }
    }
    return { hits, matched, truncated: false }
  }

  /**
   * Finds resources whose name matches, rather than their contents.
   *
   * @param query - Text to look for in the label.
   * @returns The resources that matched, best match first.
   */
  public async searchFiles(query: SearchQuery): Promise<readonly FileHit[]> {
    if (!isSearchable(query)) {
      return []
    }
    const needle = query.caseSensitive ? query.text : query.text.toLowerCase()
    return (
      (await this.source.list())
        .map((resource) => ({
          resource,
          at: (query.caseSensitive ? resource.label : resource.label.toLowerCase()).indexOf(needle),
        }))
        .filter((hit) => hit.at >= 0)
        // A name starting with what was typed is what the user meant more often
        // than one that merely contains it somewhere in the middle.
        .sort(
          (left, right) =>
            left.at - right.at || left.resource.label.localeCompare(right.resource.label),
        )
    )
  }

  /**
   * Works out what the corpus would look like with every occurrence replaced.
   *
   * @param query - What to look for.
   * @param replacement - Text to put in its place.
   * @returns One plan per resource that changes, plus any refused as too large.
   */
  public async planReplacement(
    query: SearchQuery,
    replacement: string,
  ): Promise<ReplacementOutcome> {
    if (!isSearchable(query)) {
      return { plans: [], skipped: [] }
    }
    const pattern = patternFor(query)
    if (!pattern) {
      return { plans: [], skipped: [] }
    }
    const plans: ReplacementPlan[] = []
    const skipped: IndexedResource[] = []
    for (const resource of await this.scope(query)) {
      // A plan is the resource's *whole* new text, and the caller writes it as
      // such. A resource this service cannot hold would therefore be truncated
      // to whatever part it did read, so it is refused and reported instead
      // (ADR 034).
      if ((await this.sizeOf(resource)) > CHUNKED_ABOVE_BYTES) {
        skipped.push(resource)
        continue
      }
      const contents = await this.readQuietly(resource)
      const replaced = matchesIn(contents, pattern, Number.MAX_SAFE_INTEGER).matches.length
      if (replaced > 0) {
        plans.push({ resource, contents: contents.replace(fresh(pattern), replacement), replaced })
      }
    }
    return { plans, skipped }
  }

  /**
   * Searches one resource, in pieces when it is too large to hold.
   *
   * @param resource - Resource to search.
   * @param pattern - Expression to look for.
   * @param remaining - How many more matches the caller will accept.
   * @returns The occurrences found, and whether there were more to come.
   */
  private async scan(
    resource: IndexedResource,
    pattern: RegExp,
    remaining: number,
  ): Promise<{ readonly matches: SearchMatch[]; readonly more: boolean }> {
    const bytes = await this.sizeOf(resource)
    if (bytes <= CHUNKED_ABOVE_BYTES || !this.source.readRange) {
      return matchesIn(await this.readQuietly(resource), pattern, remaining)
    }

    const matches: SearchMatch[] = []
    let at = 0
    let reported = -1
    let linesBefore = 0
    while (at < bytes) {
      const end = Math.min(bytes, at + CHUNK_BYTES)
      const chunk = await this.source.readRange(resource, at, end)
      const found = matchesIn(chunk, pattern, remaining - matches.length)
      for (const match of found.matches) {
        // Offsets and lines come back relative to the chunk; a caller wants
        // them relative to the resource. The overlap means a match can be seen
        // twice, so one already reported is skipped rather than counted again.
        const start = at + match.start
        if (start > reported) {
          matches.push({
            ...match,
            start,
            end: at + match.end,
            line: linesBefore + match.line,
          })
          reported = start
        }
      }
      if (found.more || matches.length >= remaining) {
        return { matches, more: true }
      }
      const next = end >= bytes ? bytes : end - CHUNK_OVERLAP_BYTES
      // Counted over the part being left behind only, or the overlap would
      // count its newlines twice and every later line would drift.
      linesBefore += newlinesIn(chunk.slice(0, next - at))
      at = next
    }
    return { matches, more: false }
  }

  /** Size of a resource, when the source can say. */
  private async sizeOf(resource: IndexedResource): Promise<number> {
    return (await this.source.measure?.(resource)) ?? 0
  }

  /** Lists the resources a query covers, narrowed by its include filter. */
  private async scope(query: SearchQuery): Promise<readonly IndexedResource[]> {
    const resources = await this.source.list()
    const include = query.include?.trim().toLowerCase()
    return include
      ? resources.filter((resource) => resource.locator.toLowerCase().includes(include))
      : resources
  }

  /**
   * Reads a resource, treating one that cannot be read as empty.
   *
   * A single unreadable file must not cost the user the rest of the results —
   * the same bargain the scan already makes.
   */
  private async readQuietly(resource: IndexedResource): Promise<string> {
    try {
      return await this.source.read(resource)
    } catch {
      return ''
    }
  }
}

/**
 * Builds the expression a query searches with.
 *
 * @param query - Query to compile.
 * @returns The expression, or `null` when the user typed an invalid pattern.
 */
function patternFor(query: SearchQuery): RegExp | null {
  const body = query.regex ? query.text : escapeLiteral(query.text)
  const bounded = query.wholeWord ? `\\b(?:${body})\\b` : body
  try {
    return new RegExp(bounded, query.caseSensitive ? 'gu' : 'giu')
  } catch {
    // A half-typed regular expression is the normal state of a search box, not
    // a failure worth reporting.
    return null
  }
}

/** A copy of an expression with its own iteration state. */
function fresh(pattern: RegExp): RegExp {
  return new RegExp(pattern.source, pattern.flags)
}

/** Escapes text so that it matches itself rather than being read as a pattern. */
function escapeLiteral(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Collects the occurrences in one resource, with their line and column.
 *
 * @param contents - Text to search.
 * @param pattern - Expression to look for.
 * @param remaining - How many more matches the caller will accept.
 * @returns The occurrences found, and whether there were more to come.
 */
function matchesIn(
  contents: string,
  pattern: RegExp,
  remaining: number,
): { readonly matches: SearchMatch[]; readonly more: boolean } {
  const found: SearchMatch[] = []
  const lines = contents.split('\n')
  const starts = lineStarts(lines)
  const scanner = fresh(pattern)

  for (const match of contents.matchAll(scanner)) {
    if (found.length >= remaining) {
      // Reported rather than inferred from the count: a resource whose matches
      // exactly fill the remaining budget has not been truncated.
      return { matches: found, more: true }
    }
    // An expression that can match nothing would otherwise loop forever.
    if (match[0].length === 0) {
      break
    }
    const start = match.index
    const line = lineOf(starts, start)
    found.push({
      line: line + 1,
      column: start - (starts[line] ?? 0) + 1,
      start,
      end: start + match[0].length,
      preview: lines[line] ?? '',
    })
  }
  return { matches: found, more: false }
}

/** How many line breaks a stretch of text contains. */
function newlinesIn(text: string): number {
  let count = 0
  for (const character of text) {
    if (character === '\n') {
      count += 1
    }
  }
  return count
}

/** Offset each line begins at. */
function lineStarts(lines: readonly string[]): number[] {
  const starts: number[] = []
  let offset = 0
  for (const line of lines) {
    starts.push(offset)
    offset += line.length + 1
  }
  return starts
}

/** Index of the line an offset falls on, by binary search. */
function lineOf(starts: readonly number[], offset: number): number {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if ((starts[middle] ?? 0) <= offset) {
      low = middle
    } else {
      high = middle - 1
    }
  }
  return low
}
