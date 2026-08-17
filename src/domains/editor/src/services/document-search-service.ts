import type { WorkProgress } from '../contracts'
import { countLineBreaks } from '../model'
import type { DocumentPassService } from './document-pass-service'

/** How many matches are collected before the search gives up looking. */
export const MATCH_LIMIT = 2000

/** How much of the line around a match is kept for the reader to recognise it. */
const PREVIEW_BYTES = 120

/**
 * One place a search found what it was looking for.
 */
export interface DocumentMatch {
  /** Byte offset of the match in the whole document. */
  readonly byte: number
  /** Line the match is on, counting from one. */
  readonly line: number
  /** The text around it, for recognising it in a list. */
  readonly preview: string
}

/**
 * What a search found, and whether it saw the whole document.
 */
export interface DocumentSearchOutcome {
  /** Matches in document order. */
  readonly matches: readonly DocumentMatch[]
  /** True when every byte was looked at. */
  readonly complete: boolean
  /** True when the search stopped because it had found enough. */
  readonly capped: boolean
}

/**
 * How a search should read the text.
 */
export interface DocumentSearchOptions {
  /** True when case must match. */
  readonly caseSensitive?: boolean
}

/**
 * Searches a document the editor is not holding all of.
 *
 * CodeMirror's search is a good search of the text CodeMirror has, which for a
 * windowed document is half a megabyte of a two-gigabyte file. It reports "no
 * matches" about a document containing thousands, which is worse than refusing:
 * the answer looks exactly like the truth.
 *
 * So the file is walked instead — every byte, in pieces, overlapping enough that
 * a match lying across a boundary is still found, reported as it goes and
 * stoppable at any point (ADR 036). Line numbers come out of the same count the
 * gutter uses, so a result and the gutter agree.
 */
export class DocumentSearchService {
  /**
   * Creates the service.
   *
   * @param pass - How a whole document is walked.
   */
  public constructor(private readonly pass: DocumentPassService) {}

  /**
   * Finds every occurrence of a term in a document.
   *
   * @param request - Document to search and what for.
   * @param progress - Where to report and where to yield.
   * @returns The matches, and whether the whole document was seen.
   */
  public async find(
    request: {
      readonly path: string
      readonly totalBytes: number
      readonly query: string
      readonly options?: DocumentSearchOptions
    },
    progress: WorkProgress,
  ): Promise<DocumentSearchOutcome> {
    const matches: DocumentMatch[] = []
    if (request.query.length === 0) {
      return { matches, complete: true, capped: false }
    }
    const needle = folded(request.query, request.options)
    // The document line at the byte the previous chunk ended on. Carried across
    // because each chunk repeats a little of the last, and counting that repeat
    // again would put every line number after the first chunk out by the
    // overlap.
    let atPreviousEnd = 1
    const walked = await this.pass.walk(
      { path: request.path, totalBytes: request.totalBytes, overlapping: true },
      (chunk) => {
        const hay = folded(chunk.text, request.options)
        // The repeated head is the stretch between this chunk's start and the
        // previous chunk's end, which is the only thing that can turn the line
        // at one into the line at the other.
        const atStart = atPreviousEnd - countLineBreaks(chunk.text.slice(0, chunk.repeated))
        let line = atStart
        let counted = 0
        for (let at = hay.indexOf(needle, firstWorthLooking(chunk.repeated, needle)); at !== -1;) {
          if (matches.length >= MATCH_LIMIT) {
            return
          }
          line += countLineBreaks(chunk.text.slice(counted, at))
          counted = at
          matches.push({ byte: chunk.start + at, line, preview: previewAt(chunk.text, at) })
          at = hay.indexOf(needle, at + needle.length)
        }
        atPreviousEnd = atStart + countLineBreaks(chunk.text)
      },
      cappedAt(progress, () => matches.length >= MATCH_LIMIT),
    )
    const capped = matches.length >= MATCH_LIMIT
    // Complete means "these are all of them", which is what a caller wants to
    // know — not "every byte was read". A capped search read plenty and still
    // cannot say it found everything.
    return { matches, complete: walked && !capped, capped }
  }
}

/**
 * Stops a walk once enough has been found.
 *
 * Wrapped rather than checked inside the visitor because stopping is the pass's
 * business: the visitor says what it wants, the walk decides where it is safe
 * to stop.
 *
 * @param progress - The real handle.
 * @param enough - Answers whether the search has found all it will keep.
 * @returns A handle that also reports stopped once there is enough.
 */
function cappedAt(progress: WorkProgress, enough: () => boolean): WorkProgress {
  return {
    advance: (fraction, detail) => progress.advance(fraction, detail),
    get stopped(): boolean {
      return progress.stopped || enough()
    },
    pause: () => progress.pause(),
  }
}

/**
 * Where in a chunk it is worth starting to look.
 *
 * Not at the end of the repeated head: a match lying across the boundary
 * *begins* inside the repeat, and starting after it would miss exactly the
 * matches the overlap exists to catch. Starting one term-length earlier catches
 * them and still cannot repeat one, because any match found from there ends past
 * where the previous chunk stopped.
 *
 * @param repeated - How many bytes of the chunk repeat the previous one.
 * @param needle - Term being looked for.
 * @returns The offset to search from.
 */
function firstWorthLooking(repeated: number, needle: string): number {
  return Math.max(0, repeated - needle.length + 1)
}

/** The text as the comparison should read it. */
function folded(text: string, options?: DocumentSearchOptions): string {
  return options?.caseSensitive ? text : text.toLowerCase()
}

/** The stretch of line around a match, for recognising it in a list. */
function previewAt(text: string, at: number): string {
  const from = text.lastIndexOf('\n', at) + 1
  const to = text.indexOf('\n', at)
  const line = text.slice(from, to === -1 ? text.length : to)
  return line.length > PREVIEW_BYTES ? `${line.slice(0, PREVIEW_BYTES)}…` : line
}
