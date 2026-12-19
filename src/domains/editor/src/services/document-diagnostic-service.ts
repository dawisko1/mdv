import { Emitter, type Observable } from '@mdv/common'
import type { LongWork, WorkProgress } from '../contracts'
import {
  byteLengthOf,
  countLineBreaks,
  safeCutOf,
  type Diagnostic,
  type DocumentId,
} from '../model'
import type { DocumentPassService } from './document-pass-service'

/** How many findings are collected before the sweep stops looking. */
export const FINDING_LIMIT = 2000

/**
 * One finding, placed in the document rather than in the piece it was found in.
 */
export interface PlacedDiagnostic {
  /** The finding, with its range still relative to the piece. */
  readonly diagnostic: Diagnostic
  /** Line of the document it sits on, counting from one. */
  readonly line: number
  /**
   * Byte offset of the finding in the whole document.
   *
   * The only coordinate that survives the sweep. An offset into a piece names a
   * position in something that stops existing when the pass ends, and the editor
   * cannot use one for a finding outside the window it happens to hold — moving
   * the window there is what `revealByte` is for (ADR 034, ADR 040).
   */
  readonly byte: number
  /** The line itself, for showing the finding without opening anything. */
  readonly snippet: string
}

/**
 * What checking a whole document found.
 */
export interface DiagnosticSweep {
  /** Findings in document order. */
  readonly findings: readonly PlacedDiagnostic[]
  /** True when every byte was checked and every finding kept. */
  readonly complete: boolean
}

/** Checks one stretch of a document. */
export type Checking = (documentId: DocumentId, source: string) => readonly Diagnostic[]

/**
 * Checks a document the editor is not holding all of.
 *
 * The problems list took its findings from the open buffer, which for a windowed
 * document is the window. It reported the problems of half a megabyte as the
 * problems of the file — and a clean report is exactly what someone opens a
 * problems list to see, so the failure was silent and reassuring (ADR 039).
 *
 * The read-only twin of `DocumentCorrectionService`: the same walk, the same
 * line-aligned pieces, the same treatment of each piece as a *fragment* so that
 * nothing is reported unclosed merely for being closed further on. It writes
 * nothing, so it can go forwards, which keeps the findings in document order.
 */
export class DocumentDiagnosticService {
  private readonly known = new Map<string, DiagnosticSweep>()

  private readonly running = new Map<string, Promise<DiagnosticSweep>>()

  private readonly finished = new Emitter<string>()

  /**
   * Creates the service.
   *
   * @param pass - How a whole document is walked.
   * @param check - Produces the findings of one stretch of text.
   * @param work - Where a long check is reported while it runs.
   */
  public constructor(
    private readonly pass: DocumentPassService,
    private readonly check: Checking,
    private readonly work: LongWork,
  ) {}

  /** Announces, by path, that a document's findings are ready. */
  public get checked(): Observable<string> {
    return this.finished
  }

  /**
   * Reads the findings of a document, if it has been checked.
   *
   * @param path - Document to ask about.
   * @returns What was found, or `null` when it has not been checked yet.
   */
  public knownOf(path: string): DiagnosticSweep | null {
    return this.known.get(path) ?? null
  }

  /**
   * Forgets what was found in a document.
   *
   * @param path - Document that changed.
   */
  public forget(path: string): void {
    this.known.delete(path)
  }

  /**
   * Checks a whole document once, remembering the answer.
   *
   * Shared between askers and cached afterwards, because a status bar asks on
   * every render and a pass over a large file must happen once.
   *
   * @param documentId - Document being checked.
   * @param path - Where it lives.
   * @param totalBytes - Its size.
   * @returns The findings, and whether they are all of them.
   */
  public async checkFile(
    documentId: DocumentId,
    path: string,
    totalBytes: number,
  ): Promise<DiagnosticSweep> {
    const already = this.known.get(path)
    if (already) {
      return already
    }
    const running = this.running.get(path)
    if (running) {
      return running
    }
    const walk = this.work.run(`Checking ${nameOf(path)}`, (progress) =>
      this.sweep({ documentId, path, totalBytes }, progress),
    )
    this.running.set(path, walk)
    try {
      const swept = await walk
      this.known.set(path, swept)
      this.finished.emit(path)
      return swept
    } finally {
      this.running.delete(path)
    }
  }

  /**
   * Checks a whole document, a piece at a time.
   *
   * Pieces are cut where the Markdown allows, never where the read happened to end.
   * A piece ending `<meta enabled="true" category="mumbo` is not a document with
   * a problem in it, and the parser reporting an unterminated tag there was
   * telling the truth about a piece nobody wrote (ADR 040).
   *
   * Cutting properly means the pieces tile the file exactly, which removes the
   * need for overlap and for the de-duplication that went with it: a finding is
   * in one piece or the other, never both.
   *
   * @param request - Document to check and its size.
   * @param progress - Where to report and where to yield.
   * @returns The findings, and whether they are all of them.
   */
  public async sweep(
    request: {
      readonly documentId: DocumentId
      readonly path: string
      readonly totalBytes: number
    },
    progress: WorkProgress,
  ): Promise<DiagnosticSweep> {
    const findings: PlacedDiagnostic[] = []
    let carried = ''
    let atLine = 1
    // Where the piece about to be checked begins in the file. Carried alongside
    // the text because a finding has to come back out with a position the rest
    // of the product can act on.
    let atByte = 0
    const take = (piece: string): void => {
      for (const diagnostic of this.check(request.documentId, piece)) {
        if (findings.length < FINDING_LIMIT) {
          findings.push(place(diagnostic, piece, atLine, atByte))
        }
      }
      atLine += countLineBreaks(piece)
      atByte += byteLengthOf(piece)
    }
    const walked = await this.pass.walk(
      { path: request.path, totalBytes: request.totalBytes },
      (chunk) => {
        const text = carried + chunk.text
        const cut = safeCutOf(text)
        // A construct longer than a read has nowhere safe to be cut, so it is
        // taken whole rather than carried until it exhausts memory.
        if (cut === 0 && text.length < CARRY_LIMIT) {
          carried = text
          return
        }
        carried = cut === 0 ? '' : text.slice(cut)
        take(cut === 0 ? text : text.slice(0, cut))
      },
      stopWhen(progress, () => findings.length >= FINDING_LIMIT),
    )
    if (carried.length > 0) {
      take(carried)
    }
    const capped = findings.length >= FINDING_LIMIT
    return { findings, complete: walked && !capped }
  }
}

/** How much of an unbreakable construct is held before it is checked anyway. */
const CARRY_LIMIT = 4 * 1024 * 1024

/** Puts one finding on a line of the document, with the text around it. */
function place(
  diagnostic: Diagnostic,
  text: string,
  atLine: number,
  atByte: number,
): PlacedDiagnostic {
  const offset = diagnostic.range.start
  const from = text.lastIndexOf('\n', Math.max(0, offset - 1)) + 1
  const to = text.indexOf('\n', offset)
  return {
    diagnostic,
    line: atLine + countLineBreaks(text.slice(0, offset)),
    byte: atByte + byteLengthOf(text.slice(0, offset)),
    snippet: text.slice(from, to === -1 ? text.length : to).trim(),
  }
}

/**
 * Stops a walk once enough has been found.
 *
 * @param progress - The real handle.
 * @param enough - Answers whether the sweep has all it will keep.
 * @returns A handle that also reports stopped once there is enough.
 */
function stopWhen(progress: WorkProgress, enough: () => boolean): WorkProgress {
  return {
    advance: (fraction, detail) => progress.advance(fraction, detail),
    get stopped(): boolean {
      return progress.stopped || enough()
    },
    pause: () => progress.pause(),
  }
}

/** The file name of a path, for a title a person has to read. */
function nameOf(path: string): string {
  return path.split('/').join(SEPARATOR).split(SEPARATOR).at(-1) ?? path
}

/** The Windows path separator, named rather than escaped into a pattern. */
const SEPARATOR = String.fromCharCode(92)
