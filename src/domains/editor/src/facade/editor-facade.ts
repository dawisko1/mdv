// noinspection TypeScriptRedundantGenericType

import type { Observable, Result, TextRange } from '@mdv/common'
import type {
  CompletionProvider,
  DocumentFormatter,
  DocumentParser,
  DocumentRenderer,
  DocumentRepository,
  LocalVocabulary,
  LongWork,
  OutlineBuilder,
  PairMatching,
  RevealedDocument,
  VocabularyExtractor,
  VocabularyObservation,
} from '../contracts'
import type { LineIndexService } from '../services/line-index-service'
import type {
  CorrectionSweep,
  DocumentCorrectionService,
} from '../services/document-correction-service'
import type { DocumentMetricsService } from '../services/document-metrics-service'
import type {
  DiagnosticSweep,
  DocumentDiagnosticService,
} from '../services/document-diagnostic-service'
import type {
  DocumentSearchOptions,
  DocumentSearchOutcome,
  DocumentSearchService,
} from '../services/document-search-service'
import type {
  CompletionItem,
  CompletionRequest,
  Diagnostic,
  DocumentDescriptor,
  DocumentId,
  DocumentMetrics,
  EditorDocument,
  FormatOptions,
  MarkdownTree,
  OutlineNode,
  PairMatch,
  TextEdit,
} from '../model'
import { measureDocument } from '../model'
import type { DiagnosticService } from '../services/diagnostic-service'
import type { FoldingService } from '../services/folding-service'
import type { FixOutcome, QuickFixService } from '../services/quick-fix-service'
import type { ListContinuationService } from '../services/list-continuation-service'
import type { TaskListService } from '../services/task-list-service'

/**
 * What is wrong with a document, and whether that is all of it.
 */
export interface DocumentProblems {
  /** The findings. */
  readonly problems: readonly Diagnostic[]
  /** True when every one of them was found and kept. */
  readonly complete: boolean
}

const CACHE_SIZE = 8

/**
 * Single entry point of the editor domain.
 *
 * Views depend on this facade and on the domain models only; every service
 * behind it is resolved through the container and can be replaced without the
 * view noticing.
 */
export class EditorFacade {
  private readonly trees = new Map<string, MarkdownTree>()

  /**
   * Creates the facade.
   *
   * @param parser - Produces syntax trees.
   * @param formatter - Implements the auto-format command.
   * @param completion - Answers completion requests.
   * @param diagnostics - Aggregates diagnostics from every provider.
   * @param pairs - Pairs the fences of code blocks.
   * @param outline - Builds the tree view model.
   * @param documents - Loads and stores documents.
   * @param schema - Session vocabulary fed on open and save.
   * @param quickFixes - Applies the corrections diagnostics propose.
   * @param folding - Computes the collapsible regions.
   * @param lists - Decides what Enter means in a list or a quote.
   * @param tasks - Ticks and unticks task boxes.
   * @param renderer - Renders a document for the preview.
   * @param vocabulary - Reads the vocabulary out of a document.
   */
  public constructor(
    private readonly parser: DocumentParser,
    private readonly formatter: DocumentFormatter,
    private readonly completion: CompletionProvider,
    private readonly diagnostics: DiagnosticService,
    private readonly pairs: PairMatching,
    private readonly outline: OutlineBuilder,
    private readonly documents: DocumentRepository,
    private readonly schema: LocalVocabulary,
    private readonly quickFixes: QuickFixService,
    private readonly folding: FoldingService,
    private readonly lists: ListContinuationService,
    private readonly tasks: TaskListService,
    private readonly renderer: DocumentRenderer,
    private readonly vocabulary: VocabularyExtractor,
    private readonly lines: LineIndexService,
    private readonly documentSearch: DocumentSearchService,
    private readonly corrections: DocumentCorrectionService,
    private readonly documentMetrics: DocumentMetricsService,
    private readonly documentDiagnostics: DocumentDiagnosticService,
    private readonly work: LongWork,
  ) {}

  /**
   * Measures a document, whichever way it is being held.
   *
   * The strategy chooses, not the caller. A document held whole is measured
   * from the text in hand; a document held a window at a time cannot be, and
   * measuring the window would report the size of the viewport as the size of
   * the file (ADR 039).
   *
   * Returns `null` for a windowed document that has not been measured yet, and
   * starts a pass whose result arrives through
   * {@link EditorFacade.metricsMeasured}. A status bar reading is not worth
   * making anyone wait for.
   *
   * @param path - Where the document lives.
   * @param content - Text currently held.
   * @param window - Which part of the document that text is, when it is part.
   * @returns The measurements, or `null` while they are being taken.
   */
  public metricsOf(
    path: string,
    content: string,
    window?: { readonly totalBytes: number },
  ): DocumentMetrics | null {
    if (!window) {
      return measureDocument(content)
    }
    const known = this.documentMetrics.knownOf(path)
    if (known) {
      return known
    }
    void this.documentMetrics.sweep(path, window.totalBytes)
    return null
  }

  /** Announces, by path, that a document's measurements are ready. */
  public get metricsMeasured(): Observable<string> {
    return this.documentMetrics.measured
  }

  /**
   * Forgets what was measured for a document, which has changed.
   *
   * @param path - Document that changed.
   */
  public forgetMetrics(path: string): void {
    this.documentMetrics.forget(path)
  }

  /**
   * Reports what is wrong with a document, whichever way it is being held.
   *
   * The strategy chooses, as it does for metrics. A document held whole is
   * checked from the text in hand; a document held a window at a time returns
   * `null` — not yet, not nothing — and a sweep starts whose findings arrive
   * through {@link EditorFacade.documentsChecked} (ADR 039).
   *
   * @param documentId - Document being checked.
   * @param path - Where it lives.
   * @param content - Text currently held.
   * @param window - Which part of the document that text is, when it is part.
   * @returns The findings and whether they are all of them, or `null` while a
   * sweep is running.
   */
  public problemsOf(
    documentId: DocumentId,
    path: string,
    content: string,
    window?: { readonly totalBytes: number },
  ): DocumentProblems | null {
    if (!window) {
      return { problems: this.diagnose(documentId, content), complete: true }
    }
    const known = this.documentDiagnostics.knownOf(path)
    if (known) {
      return {
        problems: known.findings.map((finding) => finding.diagnostic),
        // Carried, because a capped count shown as exact is the same lie in a
        // smaller place: "2000" and "at least 2000" are different answers.
        complete: known.complete,
      }
    }
    void this.documentDiagnostics.checkFile(documentId, path, window.totalBytes)
    return null
  }

  /** Announces, by path, that a document's findings are ready. */
  public get documentsChecked(): Observable<string> {
    return this.documentDiagnostics.checked
  }

  /**
   * Forgets what was found in a document, which has changed.
   *
   * @param path - Document that changed.
   */
  public forgetProblems(path: string): void {
    this.documentDiagnostics.forget(path)
  }

  /**
   * Checks a whole document, however much of it the editor is holding.
   *
   * {@link EditorFacade.diagnose} checks the text it is given, which for a
   * windowed document is the window — so a clean report meant nothing, and a
   * clean report is exactly what a problems list is opened to see (ADR 039).
   *
   * @param documentId - Document being checked.
   * @param path - Where it lives.
   * @param totalBytes - Its size.
   * @returns The findings, and whether they are all of them.
   */
  public diagnoseInFile(
    documentId: DocumentId,
    path: string,
    totalBytes: number,
  ): Promise<DiagnosticSweep> {
    return this.documentDiagnostics.checkFile(documentId, path, totalBytes)
  }

  /**
   * Corrects a whole document, however much of it the editor is holding.
   *
   * {@link EditorFacade.fixAll} corrects the text it is given, which for a
   * windowed document is the window — a promise the button does not keep. This
   * sweeps the file itself, backwards and on line boundaries, reporting itself
   * as work because on a large document it is (ADR 036).
   *
   * @param documentId - Document being corrected.
   * @param path - Where it lives.
   * @param totalBytes - Its size.
   * @returns What the sweep achieved.
   */
  public fixAllInFile(
    documentId: DocumentId,
    path: string,
    totalBytes: number,
  ): Promise<CorrectionSweep> {
    return this.work.run(`Correcting ${nameOf(path)}`, (progress) =>
      this.corrections.sweep({ documentId, path, totalBytes }, progress),
    )
  }

  /**
   * Searches a whole document, however much of it the editor is holding.
   *
   * The editor's own search is a good search of the text it has, which for a
   * windowed document is half a megabyte of a much larger file — so it reports
   * "no matches" about documents full of them. This walks the file instead, and
   * reports itself as work because on a large one it is (ADR 036).
   *
   * @param path - Document to search.
   * @param totalBytes - Its size.
   * @param query - Term to look for.
   * @param options - How the comparison should read the text.
   * @returns The matches, and whether they are all of them.
   */
  public findInDocument(
    path: string,
    totalBytes: number,
    query: string,
    options?: DocumentSearchOptions,
  ): Promise<DocumentSearchOutcome> {
    return this.work.run(`Searching ${nameOf(path)}`, (progress) =>
      this.documentSearch.find(
        { path, totalBytes, query, ...(options ? { options } : {}) },
        progress,
      ),
    )
  }

  /**
   * Which line of a document a byte offset falls on.
   *
   * Answers immediately from what has already been counted, and `null` when
   * the count has not reached that far — starting one in the background rather
   * than making the caller wait for a pass over the whole file. Whoever is
   * showing the number watches {@link EditorFacade.linesCounted} for the
   * answer arriving (ADR 036).
   *
   * @param path - Document to ask about.
   * @param byte - Position in it.
   * @param totalBytes - Size of the document.
   * @returns The line number counting from one, or `null` when not yet known.
   */
  public lineAt(path: string, byte: number, totalBytes: number): Promise<number | null> {
    return this.lines.lineAt(path, byte, totalBytes)
  }

  /**
   * Announces, by path, that more of a document's lines are now known.
   *
   * @returns The observable of paths whose line count has moved on.
   */
  public get linesCounted(): Observable<string> {
    return this.lines.counted
  }

  /**
   * Parses a document, reusing the tree of an unchanged source.
   *
   * @param source - Text to parse.
   * @returns The syntax tree.
   */
  public parse(source: string): MarkdownTree {
    const cached = this.trees.get(source)
    if (cached) {
      return cached
    }
    const tree = this.parser.parse(source)
    this.remember(source, tree)
    return tree
  }

  /**
   * Formats a document.
   *
   * @param source - Text to format.
   * @param options - Overrides of the workspace formatting settings.
   * @returns The formatted text, or the reason formatting was refused.
   */
  public format(source: string, options?: Partial<FormatOptions>): Result<string, Error> {
    return this.formatter.format(source, options)
  }

  /**
   * Answers a completion request.
   *
   * @param request - Document, caret, and trigger of the request.
   * @returns The proposals, the best first.
   */
  public complete(request: CompletionRequest): readonly CompletionItem[] {
    return this.completion.propose(request)
  }

  /**
   * Collects the diagnostics of a document.
   *
   * @param documentId - Identifier of the analysed document.
   * @param source - Text to analyze.
   * @param options - `partial` when the text is a window of a larger document,
   * which stops the check asserting that the document is complete (ADR 034).
   * @returns The diagnostics, ordered by position.
   */
  public diagnose(
    documentId: DocumentId,
    source: string,
    options: { readonly partial?: boolean } = {},
  ): readonly Diagnostic[] {
    return this.diagnostics.collect({
      documentId,
      source,
      tree: this.parse(source),
      partial: options.partial === true,
    })
  }

  /**
   * Applies every correction the diagnostics propose.
   *
   * Typos, repeated words, sentence casing, and article agreement are resolved
   * in one pass; a reference that resolves nowhere is reported and left alone,
   * because only the author knows which document was meant.
   *
   * @param documentId - Identifier of the analysed document.
   * @param source - Text to correct.
   * @returns The corrected text and an account of what changed.
   */
  /**
   * Measures a document: how much of it there is, in the units people ask about.
   *
   * @param source - Document text.
   * @returns The counts, including an estimate of the tokens a model would
   * spend on it.
   */
  public measure(source: string): DocumentMetrics {
    return measureDocument(source)
  }

  public fixAll(documentId: DocumentId, source: string): FixOutcome {
    return this.quickFixes.fixAll({ documentId, source, tree: this.parse(source) })
  }

  /**
   * Finds the region that folds away from a line.
   *
   * @param source - Document text.
   * @param lineStart - Offset of the first character of the line.
   * @param lineEnd - Offset just past the last character of the line.
   * @returns The range to collapse, or `null` when the line opens nothing.
   */
  public foldableAt(source: string, lineStart: number, lineEnd: number): TextRange | null {
    return this.folding.foldableAt(this.parse(source), lineStart, lineEnd)
  }

  /**
   * Computes what Enter stands for at a caret: the next list item, the next
   * quote line, or the end of a list.
   *
   * @param source - Document text as it stands before the line break.
   * @param offset - Caret offset at which Enter was pressed.
   * @returns The edit to apply, or `null` when Enter is just a line break.
   */
  public continueList(source: string, offset: number): TextEdit | null {
    return this.lists.resolve(this.parse(source), offset)
  }

  /**
   * Computes the edit that ticks or unticks one task box.
   *
   * @param source - Document text.
   * @param index - Position of the task among the document's tasks.
   * @returns The edit to apply, or `null` when there is no such task.
   */
  public toggleTask(source: string, index: number): TextEdit | null {
    return this.tasks.toggle(this.parse(source), index)
  }

  /**
   * Renders a document for reading.
   *
   * @param source - Document text.
   * @param documentId - Document the text belongs to.
   * @returns Unsanitised HTML; the view sanitises it for wherever it puts it.
   */
  public render(source: string, documentId: DocumentId): string {
    return this.renderer.render(source, documentId)
  }

  /**
   * Reads the vocabulary of a document: code languages and tags.
   *
   * @param source - Document text.
   * @returns The observations an index can learn from.
   */
  public vocabularyOf(source: string): readonly VocabularyObservation[] {
    return this.vocabulary.extract(source)
  }

  /**
   * Finds the pair of delimiters the caret sits on, such as a code fence.
   *
   * @param source - Document text.
   * @param offset - Caret offset.
   * @returns The matched pair, or `null` when the caret sits on no delimiter.
   */
  public matchPair(source: string, offset: number): PairMatch | null {
    return this.pairs.match(this.parse(source), offset)
  }

  /**
   * Builds the outline of a document.
   *
   * @param source - Document text.
   * @returns The root outline nodes.
   */
  public outlineOf(source: string): readonly OutlineNode[] {
    return this.outline.build(this.parse(source))
  }

  /**
   * Opens a document from storage and learns its vocabulary.
   *
   * @param path - Absolute path of the document.
   * @returns The loaded document, or `null` when the path holds none.
   */
  public async open(path: string): Promise<EditorDocument | null> {
    const document = await this.documents.findByPath(path)
    if (document) {
      this.schema.learn(document.id, this.parse(document.content))
    }
    return document
  }

  /**
   * Moves a partly-held document's window to cover a position.
   *
   * Returns the document unchanged when it is held whole, or when the position
   * is already inside what is held (ADR 034).
   *
   * @param document - Document being read.
   * @param at - Character offset within the held text.
   * @returns The document, with whatever part now covers the position.
   */
  public revealAt(document: EditorDocument, at: number): Promise<RevealedDocument> {
    return this.documents.openAt(document, at)
  }

  /**
   * Moves a partly-held document's window to a position in the document.
   *
   * @param document - Document being read.
   * @param at - Byte offset in the whole document.
   * @returns The document, and where that position sits in the held text.
   */
  public revealAtByte(document: EditorDocument, at: number): Promise<RevealedDocument> {
    return this.documents.openAtByte(document, at)
  }

  /**
   * Stores a document and refreshes its vocabulary.
   *
   * @param document - Document to persist.
   * @returns The persisted document, marked clean.
   */
  public async save(document: EditorDocument): Promise<EditorDocument> {
    const saved = await this.documents.save(document)
    this.schema.learn(saved.id, this.parse(saved.content))
    return saved
  }

  /**
   * Lists the documents of a workspace root.
   *
   * @param root - Absolute path of the workspace root.
   * @returns The descriptors of every Markdown document below the root.
   */
  public list(root: string): Promise<readonly DocumentDescriptor[]> {
    return this.documents.list(root)
  }

  /** Stores a tree, dropping the oldest entry when the cache is full. */
  private remember(source: string, tree: MarkdownTree): void {
    if (this.trees.size >= CACHE_SIZE) {
      const oldest = this.trees.keys().next()
      if (!oldest.done) {
        this.trees.delete(oldest.value)
      }
    }
    this.trees.set(source, tree)
  }
}

/** The file name of a path, for a title a person has to read. */
function nameOf(path: string): string {
  return path.split(/[\\/]/u).at(-1) ?? path
}
