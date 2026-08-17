import { Emitter, type Observable } from '@xmled/common'
import type { LongWork, RangedStorage, WorkProgress } from '../contracts'
import { CHECKPOINT_BYTES, DocumentLines, countLineBreaks } from '../model'
import type { DocumentPassService } from './document-pass-service'

/**
 * Beyond this much unread ground, counting is reported as work.
 *
 * A window moving by a page counts a few hundred kilobytes and nobody needs to
 * be told. Jumping to the end of two gigabytes counts two gigabytes, and being
 * told is the difference between waiting and thinking it has hung.
 */
const WORTH_REPORTING_BYTES = 4 * 1024 * 1024

/**
 * Works out which line of a document any position is on.
 *
 * The editor can only count the lines it is holding, so a window opened four
 * million lines into a file numbers its first line `1`. That is not a cosmetic
 * wrong: it is the only number on screen that says where you are, and it says
 * the wrong thing with complete confidence.
 *
 * The real number is the count of line breaks before the position, and there is
 * no shortcut — line breaks are not evenly spaced, so the only way to know how
 * many come before a position is to have looked. So this looks, once, on demand,
 * and leaves a mark every megabyte on the way. Reading forward costs the ground
 * newly covered; coming back costs nothing; and a jump to the far end of a large
 * file costs a pass over it, reported as work rather than as a frozen window
 * (ADR 036).
 */
export class LineIndexService {
  private readonly indexes = new Map<string, DocumentLines>()

  private readonly counting = new Map<string, Promise<DocumentLines>>()

  private readonly extended = new Emitter<string>()

  /**
   * Creates the service.
   *
   * @param storage - Storage able to serve part of a file.
   * @param pass - How a whole document is walked.
   * @param work - Where a long count is reported while it runs.
   */
  public constructor(
    private readonly storage: RangedStorage,
    private readonly pass: DocumentPassService,
    private readonly work: LongWork,
  ) {}

  /**
   * Reads what is currently known about a document's lines.
   *
   * @param path - Document to ask about.
   * @returns The index, or `null` when nothing has been counted yet.
   */
  public knownOf(path: string): DocumentLines | null {
    return this.indexes.get(path) ?? null
  }

  /**
   * Announces, by path, that more of a document's lines are now known.
   *
   * The counterpart of {@link LineIndexService.lineAt} answering `null`: it
   * refuses to make the reader wait for a pass over two gigabytes, so something
   * has to say when the answer has arrived. Whoever is showing a line number
   * subscribes; this never learns who (ADR 027).
   */
  public get counted(): Observable<string> {
    return this.extended
  }

  /**
   * Forgets what was counted for a document.
   *
   * Called when the file changes underneath the index: every mark past the edit
   * is a byte offset that now points somewhere else, and a line number that is
   * confidently wrong is worse than none.
   *
   * @param path - Document to forget.
   */
  public forget(path: string): void {
    this.indexes.delete(path)
  }

  /**
   * Finds the line number a position sits on, counting whatever it takes.
   *
   * @param path - Document to ask about.
   * @param byte - Position in it.
   * @param totalBytes - Size of the document.
   * @returns The line number counting from one, or `null` when the count was
   * asked to stop before it reached the position.
   */
  public async lineAt(path: string, byte: number, totalBytes: number): Promise<number | null> {
    if (byte <= 0) {
      return 1
    }
    const mark = this.indexes.get(path)?.before(byte)
    if (!mark) {
      // Deliberately not awaited. Counting to here may be a pass over the whole
      // file, and the reader asked to see the text — making them wait for a
      // line number they did not ask for would be the slower kind of wrong.
      void this.reach(path, byte, totalBytes)
      return null
    }
    // The remainder, which is the point of the marks: at most one megabyte,
    // rather than however far into the file the reader has gone.
    return mark.line + countLineBreaks(await this.storage.readRange(path, mark.byte, byte))
  }

  /**
   * Counts far enough into a document to answer for a position.
   *
   * Concurrent askers share one count: two tabs on the same file, or a window
   * move arriving while the last one is still counting, must not start a second
   * pass over the same gigabytes.
   */
  private async reach(path: string, byte: number, totalBytes: number): Promise<DocumentLines> {
    const known = this.indexes.get(path)
    if (known?.before(byte)) {
      return known
    }
    const running = this.counting.get(path)
    if (running) {
      await running
      return this.indexes.get(path) ?? new DocumentLines([], 0, totalBytes)
    }
    const count = this.countTo(path, byte, totalBytes)
    this.counting.set(path, count)
    try {
      const index = await count
      this.extended.emit(path)
      return index
    } finally {
      this.counting.delete(path)
    }
  }

  /** Walks from wherever the count got to, up to a position. */
  private async countTo(path: string, byte: number, totalBytes: number): Promise<DocumentLines> {
    const from = this.indexes.get(path)?.scanned ?? 0
    const title = `Counting the lines of ${nameOf(path)}`
    const walk = (progress: WorkProgress): Promise<DocumentLines> =>
      this.extend(path, { from, to: byte, totalBytes }, progress)
    // Silent when the ground to cover is small: a window moving by a page is not
    // an event, and a task that flashes up for every scroll is noise.
    return byte - from < WORTH_REPORTING_BYTES
      ? walk(quietly())
      : this.work.run(title, (progress) => walk(progress))
  }

  /** Reads the ground between two positions, marking the lines as it goes. */
  private async extend(
    path: string,
    span: { readonly from: number; readonly to: number; readonly totalBytes: number },
    progress: WorkProgress,
  ): Promise<DocumentLines> {
    const marks = [...(this.indexes.get(path)?.marks ?? [{ byte: 0, line: 1 }])]
    let line = marks.at(-1)?.line ?? 1
    let nextMark = (marks.at(-1)?.byte ?? 0) + CHECKPOINT_BYTES
    let reached = span.from
    await this.pass.walk(
      // Walked only as far as the question needs. Progress is reported against
      // that, which is what the user is actually waiting for — not against a
      // file they never asked to have read whole.
      { path, totalBytes: Math.min(span.totalBytes, span.to), from: span.from },
      (chunk) => {
        line += countLineBreaks(chunk.text)
        reached = chunk.end
        // Marked at a chunk edge rather than at the boundary itself: a mark has
        // to sit where the count is exact, and it is only exact where a chunk
        // ends.
        if (chunk.end >= nextMark) {
          marks.push({ byte: chunk.end, line })
          nextMark = chunk.end + CHECKPOINT_BYTES
        }
      },
      progress,
    )
    const index = new DocumentLines(marks, reached, span.totalBytes)
    this.indexes.set(path, index)
    return index
  }
}

/**
 * A handle for counting nobody needs to be told about.
 *
 * Still yields: a short count is short in bytes, not necessarily in time, and
 * the reason to hand the host the floor does not go away because the work is
 * small.
 */
function quietly(): WorkProgress {
  return {
    advance: () => undefined,
    stopped: false,
    pause: () => Promise.resolve(),
  }
}

/** The file name of a path, for a title a person has to read. */
function nameOf(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path
}
