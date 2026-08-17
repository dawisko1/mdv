/**
 * How far apart the line index puts its marks.
 *
 * Every mark costs a little memory forever and saves part of a read whenever
 * the window moves. At a megabyte, a two-gigabyte file is two thousand marks —
 * nothing — and finding the line at any position costs at most one megabyte
 * read on top of the window that was being loaded anyway.
 */
export const CHECKPOINT_BYTES = 1024 * 1024

/**
 * A place in a document whose line number is known exactly.
 */
export interface LineCheckpoint {
  /** Byte offset in the document. */
  readonly byte: number
  /** Number of the line beginning at that offset, counting from one. */
  readonly line: number
}

/**
 * What is known about where the lines of a document are.
 *
 * A document held a window at a time has no line numbers of its own: the editor
 * can count the lines it is holding, and that count starts at one however far
 * into the file the window sits. The gutter said `1` beside line four million,
 * which is not a small cosmetic wrong — it is the only number on screen that
 * says where you are.
 *
 * Knowing the real number means counting every line break before the window,
 * and there is no cheaper answer: line breaks are not evenly spaced. So they are
 * counted once, in the background, and marked often enough that the remainder is
 * a short read (ADR 036).
 */
export class DocumentLines {
  /**
   * Creates an index.
   *
   * @param marks - Checkpoints in ascending byte order.
   * @param scanned - Byte offset the scan has reached; positions beyond it have
   * no known line number yet.
   * @param totalBytes - Size of the whole document.
   */
  public constructor(
    public readonly marks: readonly LineCheckpoint[],
    public readonly scanned: number,
    public readonly totalBytes: number,
  ) {}

  /** True once every line of the document has been counted. */
  public get complete(): boolean {
    return this.scanned >= this.totalBytes
  }

  /**
   * Finds the last mark at or before a position.
   *
   * @param byte - Position in the document.
   * @returns The mark to count on from, or `null` when the scan has not reached
   * the position yet.
   */
  public before(byte: number): LineCheckpoint | null {
    if (byte > this.scanned) {
      return null
    }
    let found: LineCheckpoint | null = null
    for (const mark of this.marks) {
      if (mark.byte > byte) {
        break
      }
      found = mark
    }
    return found
  }
}

/**
 * Counts the line breaks in a stretch of text.
 *
 * Written as a scan for `\n` rather than a split, because splitting a megabyte
 * allocates a megabyte of pieces to count them and then throws them away. A
 * carriage return is not counted separately: every line ending contains exactly
 * one `\n`, so counting those counts lines however the file was written.
 *
 * @param text - Text to count in.
 * @returns How many line breaks it contains.
 */
export function countLineBreaks(text: string): number {
  let breaks = 0
  let at = text.indexOf('\n')
  while (at !== -1) {
    breaks += 1
    at = text.indexOf('\n', at + 1)
  }
  return breaks
}
