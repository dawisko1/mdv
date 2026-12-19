import { type Registry, token } from '@mdv/ioc'
import type {
  CompletionProvider,
  DiagnosticProvider,
  DictionaryPort,
  DocumentFormatter,
  DocumentParser,
  DocumentRenderer,
  DocumentRepository,
  LanguageCheck,
  LanguageRule,
  LocalVocabulary,
  LongWork,
  RangedStorage,
  OutlineBuilder,
  PairMatching,
  ReferenceIndexPort,
  SchemaProvider,
  VocabularyExtractor,
  VocabularyIndexPort,
} from './contracts'
import type { LargeDocumentService } from './services/large-document-service'
import type { DocumentPassService } from './services/document-pass-service'
import type { LineIndexService } from './services/line-index-service'
import type { DocumentSearchService } from './services/document-search-service'
import type { DocumentCorrectionService } from './services/document-correction-service'
import type { DocumentMetricsService } from './services/document-metrics-service'
import type { DocumentDiagnosticService } from './services/document-diagnostic-service'
import type { FormatOptions } from './model'
import type { EditorFacade } from './facade/editor-facade'
import type { DiagnosticService } from './services/diagnostic-service'
import type { FoldingService } from './services/folding-service'
import type { QuickFixService } from './services/quick-fix-service'
import type { ListContinuationService } from './services/list-continuation-service'
import type { TaskListService } from './services/task-list-service'

/**
 * Abstractions the editor domain publishes to the container.
 */
export const EditorTokens = {
  /** Facade consumed by every view. */
  Facade: token<EditorFacade>('editor.facade'),
  /**
   * Storage able to serve part of a file.
   *
   * Left unbound by a host whose storage cannot: the editor asks whether it is
   * there and reads documents whole when it is not (ADR 034).
   */
  RangedStorage: token<RangedStorage>('editor.ranged-storage'),
  /** Opens documents too large to hold, a window at a time. */
  LargeDocuments: token<LargeDocumentService>('editor.large-documents'),
  /** The one way a document too large to hold is read end to end. */
  Pass: token<DocumentPassService>('editor.pass'),
  /** Works out which line of a document a byte offset falls on. */
  Lines: token<LineIndexService>('editor.lines'),
  /** Searches a document the editor is not holding all of. */
  DocumentSearch: token<DocumentSearchService>('editor.document-search'),
  /** Corrects a document the editor is not holding all of. */
  Corrections: token<DocumentCorrectionService>('editor.corrections'),
  /** Measures a document the editor is not holding all of. */
  DocumentMetrics: token<DocumentMetricsService>('editor.document-metrics'),
  /** Checks a document the editor is not holding all of. */
  DocumentDiagnostics: token<DocumentDiagnosticService>('editor.document-diagnostics'),
  /**
   * Where work too long for one frame is reported.
   *
   * Left unbound on purpose: an application with nowhere to show progress still
   * counts, searches and corrects — it just does so quietly (ADR 036).
   */
  LongWork: token<LongWork>('editor.long-work'),
  /** Lexer and parser. */
  Parser: token<DocumentParser>('editor.parser'),
  /** Renders a document for the preview. */
  Renderer: token<DocumentRenderer>('editor.renderer'),
  /** Auto-format implementation. */
  Formatter: token<DocumentFormatter>('editor.formatter'),
  /** Formatting settings. */
  FormatOptions: token<FormatOptions>('editor.format-options'),
  /** Completion implementation. */
  Completion: token<CompletionProvider>('editor.completion'),
  /** Aggregator of diagnostics. */
  Diagnostics: token<DiagnosticService>('editor.diagnostics'),
  /** Registry every diagnostic contributor adds itself to. */
  DiagnosticProviders: token<Registry<DiagnosticProvider>>('editor.diagnostic-providers'),
  /** Natural language check. */
  LanguageCheck: token<LanguageCheck>('editor.language-check'),
  /** Rules the language check applies. */
  LanguageRules: token<readonly LanguageRule[]>('editor.language-rules'),
  /** Word knowledge behind the spelling rule. */
  Dictionary: token<DictionaryPort>('editor.dictionary'),
  /** Vocabulary driving completion, corpus and session merged. */
  Schema: token<SchemaProvider>('editor.schema'),
  /** Vocabulary of this session, exposed so the facade can teach it. */
  SchemaIndex: token<LocalVocabulary>('editor.schema-index'),
  /** Reads the corpus vocabulary, bound by whoever installs an index. */
  VocabularyIndex: token<VocabularyIndexPort>('editor.vocabulary-index'),
  /** Reads the vocabulary out of one document. */
  Vocabulary: token<VocabularyExtractor>('editor.vocabulary'),
  /** Applies every unambiguous correction to a document. */
  QuickFixes: token<QuickFixService>('editor.quick-fixes'),
  /** Computes the collapsible regions of a document. */
  Folding: token<FoldingService>('editor.folding'),
  /** Decides what Enter means in a list or a quote. */
  ListContinuation: token<ListContinuationService>('editor.list-continuation'),
  /** Ticks and unticks task boxes. */
  TaskList: token<TaskListService>('editor.task-list'),
  /** Read the model of the document graph. */
  ReferenceIndex: token<ReferenceIndexPort>('editor.reference-index'),
  /** Document persistence. */
  Documents: token<DocumentRepository>('editor.documents'),
  /** Tree view projection. */
  Outline: token<OutlineBuilder>('editor.outline'),
  /** Pairs the fences of a code block for highlighting. */
  PairMatcher: token<PairMatching>('editor.pair-matcher'),
} as const
