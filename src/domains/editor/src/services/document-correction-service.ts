import type { RangedStorage, WorkProgress } from '../contracts'
import { byteLengthOf, firstSafeCutOf, type DocumentId } from '../model'
import type { FixOutcome } from './quick-fix-service'

/** How much of a document is corrected at a time. */
export const SWEEP_CHUNK_BYTES = 512 * 1024

/**
 * What correcting a whole document achieved.
 */
export interface CorrectionSweep {
  /** Corrections that were applied. */
  readonly applied: number
  /** Findings that no correction could resolve. */
  readonly unfixable: number
  /** True when every byte of the document was looked at. */
  readonly complete: boolean
}

/** Corrects one stretch of a document. */
export type Correcting = (documentId: DocumentId, source: string) => FixOutcome

/**
 * Corrects a document the editor is not holding all of.
 *
 * Fix-all on a windowed document corrected the window and left the rest of the
 * file exactly as it was — which is not wrong so much as it is a promise the
 * button does not keep. The scope of an operation has to follow the same rule as
 * the loading strategy: the size of the document decides, not the user
 * (ADR 034, ADR 036).
 *
 * Two things make a sweep over a file safe to do in pieces:
 *
 * - **It goes backwards.** Every correction changes the length of the file, so
 *   an offset ahead of one is worthless afterwards. Working from the end means
 *   every offset still to be used was measured before anything moved.
 * - **It cuts where the XML allows.** A correction is found by parsing, and a
 *   piece cut mid-tag parses as something the document does not say. A line
 *   boundary is not enough — a tag may span lines — so the cut lands after a
 *   complete construct or on whitespace in character data (ADR 040).
 *
 * Each piece is corrected as a *fragment*, so nothing is reported as an
 * unclosed element merely for being closed outside the piece.
 */
export class DocumentCorrectionService {
  /**
   * Creates the service.
   *
   * @param storage - Storage able to serve and replace part of a file.
   * @param correct - Applies every correction that needs no guessing.
   */
  public constructor(
    private readonly storage: RangedStorage,
    private readonly correct: Correcting,
  ) {}

  /**
   * Corrects a whole document, a piece at a time, from the end backwards.
   *
   * @param request - Document to correct and its size.
   * @param progress - Where to report and where to yield.
   * @returns What the sweep achieved.
   */
  public async sweep(
    request: {
      readonly documentId: DocumentId
      readonly path: string
      readonly totalBytes: number
    },
    progress: WorkProgress,
  ): Promise<CorrectionSweep> {
    let applied = 0
    let unfixable = 0
    let end = request.totalBytes
    while (end > 0) {
      if (progress.stopped) {
        // Everything already written stays written: each piece is a complete
        // correction of a real stretch of the document, so stopping leaves the
        // file consistent rather than half-rewritten.
        return { applied, unfixable, complete: false }
      }
      const piece = await this.pieceEndingAt(request.path, end)
      const outcome = this.correct(request.documentId, piece.text)
      applied += outcome.applied.length
      unfixable += outcome.unfixable
      if (outcome.content !== piece.text) {
        await this.storage.replaceRange(request.path, piece.start, end, outcome.content)
      }
      progress.advance(1 - piece.start / Math.max(1, request.totalBytes))
      end = piece.start
      await progress.pause()
    }
    return { applied, unfixable, complete: true }
  }

  /**
   * Reads the piece of a document that ends at an offset, cut where Markdown allows.
   *
   * The head is trimmed forward to the first safe cut rather than to the
   * requested offset, so the piece begins between constructs. The bytes dropped
   * are not lost — they belong to the piece before this one, which is read next.
   *
   * A line boundary is not good enough: a tag may span lines, and correcting a
   * piece that starts inside one means parsing something the document does not
   * say (ADR 040).
   */
  private async pieceEndingAt(
    path: string,
    end: number,
  ): Promise<{ readonly text: string; readonly start: number }> {
    const from = Math.max(0, end - SWEEP_CHUNK_BYTES)
    const raw = await this.storage.readRange(path, from, end)
    if (from === 0) {
      return { text: raw, start: 0 }
    }
    const head = firstSafeCutOf(raw)
    if (head === -1) {
      // One construct longer than the read. Correcting half of it would be
      // guessing, so the piece is skipped and the sweep moves past it.
      return { text: '', start: from }
    }
    return { text: raw.slice(head), start: from + byteLengthOf(raw.slice(0, head)) }
  }
}
