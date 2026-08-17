import type { RangedStorage, WorkProgress } from '../contracts'

/** How much is read at a time while walking a document. */
export const PASS_CHUNK_BYTES = 1024 * 1024

/**
 * How much of the previous chunk each chunk repeats.
 *
 * A pattern lying across a boundary is in neither chunk, so every chunk begins a
 * little before the last one ended. Whoever is looking is responsible for not
 * reporting the overlap twice; the alternative — never finding those matches at
 * all — is worse and silent.
 */
export const PASS_OVERLAP_BYTES = 4 * 1024

/**
 * One piece of a document, and where it came from.
 */
export interface DocumentChunk {
  /** Text of the piece. */
  readonly text: string
  /** Byte offset the piece begins at. */
  readonly start: number
  /** Byte offset just past it, as it was asked for. */
  readonly end: number
  /** How many bytes of the front repeat the previous chunk. */
  readonly repeated: number
}

/**
 * What a walk was asked to do.
 */
export interface PassRequest {
  /** File to walk. */
  readonly path: string
  /** Its size in bytes. */
  readonly totalBytes: number
  /** Byte offset to begin at; the start of the file by default. */
  readonly from?: number
  /** True when chunks should overlap, for anything matching across a boundary. */
  readonly overlapping?: boolean
}

/**
 * Walks a document that is too large to hold, a piece at a time.
 *
 * The one way anything in this domain reads a whole large file. Written once
 * because the hard parts are the same every time and wrong in the same ways
 * every time: chaining by the byte offsets that were *asked for* rather than by
 * the length of what came back, repeating enough of each chunk that a match
 * across a boundary is still found, reporting progress against the file rather
 * than against the chunk, and handing the host the floor often enough that the
 * window still paints (ADR 036).
 *
 * Chaining by requested offsets is what keeps the arithmetic exact. A ranged
 * read may drop a character cut in half at either edge, so the text that comes
 * back is not always the length that was asked for — but the next read starts
 * where this one was asked to end, so no byte is ever counted twice or skipped.
 */
export class DocumentPassService {
  /**
   * Creates the service.
   *
   * @param storage - Storage able to serve part of a file.
   */
  public constructor(private readonly storage: RangedStorage) {}

  /**
   * Reads a document from end to end, handing over each piece.
   *
   * Stops early and returns `false` when the work is asked to stop, so a caller
   * can tell "finished" from "stopped halfway" — which matters when the answer
   * is a count of what was found.
   *
   * @param request - File to walk and how.
   * @param visit - Called with each piece, in order.
   * @param progress - Where to report and where to yield.
   * @returns True when the whole document was walked.
   */
  public async walk(
    request: PassRequest,
    visit: (chunk: DocumentChunk) => void | Promise<void>,
    progress: WorkProgress,
  ): Promise<boolean> {
    const overlap = request.overlapping ? PASS_OVERLAP_BYTES : 0
    let at = Math.max(0, request.from ?? 0)
    while (at < request.totalBytes) {
      if (progress.stopped) {
        return false
      }
      const chunk = await this.readAt(request, at, overlap)
      await visit(chunk)
      progress.advance(chunk.end / Math.max(1, request.totalBytes))
      at = chunk.end
      // After the visit, not before: yielding first would leave the host
      // painting between a read and the work that gives it meaning.
      await progress.pause()
    }
    return true
  }

  /** Reads one piece, with however much of the previous one repeats. */
  private async readAt(request: PassRequest, at: number, overlap: number): Promise<DocumentChunk> {
    const from = at === 0 ? 0 : Math.max(0, at - overlap)
    const end = Math.min(request.totalBytes, at + PASS_CHUNK_BYTES)
    return {
      text: await this.storage.readRange(request.path, from, end),
      start: from,
      end,
      repeated: at - from,
    }
  }
}
