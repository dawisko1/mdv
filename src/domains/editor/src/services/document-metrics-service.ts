import { Emitter, type Observable } from '@xmled/common'
import type { LongWork, WorkProgress } from '../contracts'
import {
  EMPTY_METRICS,
  countLineBreaks,
  measureDocument,
  safeCutOf,
  type DocumentMetrics,
} from '../model'
import type { DocumentPassService } from './document-pass-service'

/**
 * Measures a document the editor is not holding all of.
 *
 * A word count taken from the window is a word count of the window. On a file of
 * two gigabytes the status bar read `22 w` — a true statement about the text on
 * screen and a false one about the document, told in the place people go
 * precisely because they want to know about the document (ADR 039).
 *
 * CodeMirror cannot answer this and must not be asked. It holds half a megabyte
 * of a file it has never seen the rest of; the only thing that can count the
 * document is something that reads the document.
 *
 * Answers are cached per path and thrown away when the file changes, in the same
 * shape as the line index: what is known comes back at once, what is not starts a
 * pass and arrives through {@link DocumentMetricsService.measured}.
 */
export class DocumentMetricsService {
  private readonly known = new Map<string, DocumentMetrics>()

  private readonly running = new Map<string, Promise<DocumentMetrics>>()

  private readonly finished = new Emitter<string>()

  /**
   * Creates the service.
   *
   * @param pass - How a whole document is walked.
   * @param work - Where a long measurement is reported while it runs.
   */
  public constructor(
    private readonly pass: DocumentPassService,
    private readonly work: LongWork,
  ) {}

  /** Announces, by path, that a document's measurements are ready. */
  public get measured(): Observable<string> {
    return this.finished
  }

  /**
   * Reads the measurements of a document, if they have been taken.
   *
   * @param path - Document to ask about.
   * @returns What was measured, or `null` when nothing has been yet.
   */
  public knownOf(path: string): DocumentMetrics | null {
    return this.known.get(path) ?? null
  }

  /**
   * Forgets what was measured for a document.
   *
   * @param path - Document that changed.
   */
  public forget(path: string): void {
    this.known.delete(path)
  }

  /**
   * Measures a whole document, in the background.
   *
   * Deliberately not awaited by its caller: a status bar reading is not worth
   * making anyone wait for, and a pass over two gigabytes is a wait.
   *
   * @param path - Document to measure.
   * @param totalBytes - Its size.
   * @returns What was measured.
   */
  public async sweep(path: string, totalBytes: number): Promise<DocumentMetrics> {
    const already = this.known.get(path)
    if (already) {
      return already
    }
    const running = this.running.get(path)
    if (running) {
      return running
    }
    const walk = this.work.run(`Measuring ${nameOf(path)}`, (progress) =>
      this.walk(path, totalBytes, progress),
    )
    this.running.set(path, walk)
    try {
      const metrics = await walk
      this.known.set(path, metrics)
      this.finished.emit(path)
      return metrics
    } finally {
      this.running.delete(path)
    }
  }

  /**
   * Adds up the measurements of every piece of the document.
   *
   * Pieces are cut where the XML allows, never at the chunk edge the reads
   * happen to land on. A word cut in half is two words, and three chunk
   * boundaries is three extra words in a total nobody can check — the kind of
   * wrong that is small enough to survive review and large enough to be a lie.
   * A tag cut in half is worse: its attributes end up counted as text
   * (ADR 040).
   *
   * The tail of each read is carried into the next, so the pieces tile the file
   * exactly: no overlap to double-count and no gap to miss.
   */
  private async walk(
    path: string,
    totalBytes: number,
    progress: WorkProgress,
  ): Promise<DocumentMetrics> {
    if (totalBytes === 0) {
      return measureDocument('')
    }
    let total: DocumentMetrics = { ...EMPTY_METRICS }
    const names = new Set<string>()
    let carried = ''
    // Counted separately from the pieces' own line counts. A piece no longer
    // ends on a line break, so its last line is the next piece's first, and
    // summing them would count one line twice at every boundary.
    let breaks = 0
    let endsBroken = false
    const take = (piece: string): void => {
      total = add(total, measureDocument(piece))
      breaks += countLineBreaks(piece)
      endsBroken = piece.endsWith(LINE_BREAK)
      for (const name of namesIn(piece)) {
        names.add(name)
      }
    }
    await this.pass.walk(
      { path, totalBytes },
      (chunk) => {
        const text = carried + chunk.text
        const cut = safeCutOf(text)
        // A construct longer than a read has nowhere safe to be cut, so it is
        // measured whole rather than carried until it exhausts memory.
        if (cut === 0 && text.length < CARRY_LIMIT) {
          carried = text
          return
        }
        carried = cut === 0 ? '' : text.slice(cut)
        take(cut === 0 ? text : text.slice(0, cut))
      },
      progress,
    )
    if (carried.length > 0) {
      take(carried)
    }
    return {
      ...total,
      elementNames: names.size,
      // The same arithmetic `countLines` does over a whole document: a break
      // opens a line, and a document not ending on one still has a last line.
      lines: endsBroken ? breaks : breaks + 1,
    }
  }
}

/** The line break, named rather than escaped into a literal. */
const LINE_BREAK = String.fromCharCode(10)

/** How much of an unbreakable construct is held before it is measured anyway. */
const CARRY_LIMIT = 4 * 1024 * 1024

/**
 * Adds one piece's measurements to the running total.
 *
 * Every count is a simple sum except lines, which are counted from line breaks
 * afterwards: a piece not cut on a break shares its last line with the next.
 *
 * @param total - Running total.
 * @param piece - What the piece measured.
 * @returns The new total.
 */
function add(total: DocumentMetrics, piece: DocumentMetrics): DocumentMetrics {
  return {
    characters: total.characters + piece.characters,
    textCharacters: total.textCharacters + piece.textCharacters,
    words: total.words + piece.words,
    // Replaced afterwards from the break count: lines do not sum across
    // pieces that were not cut on a line break.
    lines: 0,
    tags: total.tags + piece.tags,
    // Replaced afterwards from the set: distinct names cannot be summed.
    elementNames: 0,
    attributes: total.attributes + piece.attributes,
    estimatedTokens: total.estimatedTokens + piece.estimatedTokens,
  }
}

const TAG = /<([A-Za-z_:][-A-Za-z0-9_:.]*)/gu

/**
 * Element names in a piece.
 *
 * No trimming needed: a piece ends at a line break, and a tag's `<` and its name
 * are adjacent, so a name is never cut in half by a piece boundary.
 *
 * @param text - Piece of the document.
 * @returns The names it contains.
 */
function namesIn(text: string): readonly string[] {
  return [...text.matchAll(TAG)].map((match) => match[1] ?? '')
}

/** The file name of a path, for a title a person has to read. */
function nameOf(path: string): string {
  return path.split(/[\\/]/u).at(-1) ?? path
}
