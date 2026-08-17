import { type Registry, token } from '@xmled/ioc'
import type {
  CompletionProvider,
  DiagnosticProvider,
  DictionaryPort,
  DocumentFormatter,
  DocumentParser,
  DocumentRepository,
  LanguageCheck,
  LanguageRule,
  LocalVocabulary,
  RangedStorage,
  OutlineBuilder,
  ReferenceIndexPort,
  SchemaProvider,
  TagMatching,
  VocabularyExtractor,
  VocabularyIndexPort,
} from './contracts'
import type { LargeDocumentService } from './services/large-document-service'
import type { FormatOptions } from './model'
import type { EditorFacade } from './facade/editor-facade'
import type { DiagnosticService } from './services/diagnostic-service'
import type { FoldingService } from './services/folding-service'
import type { QuickFixService } from './services/quick-fix-service'
import type { SelfClosingService } from './services/self-closing-service'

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
  /** Lexer and parser. */
  Parser: token<DocumentParser>('editor.parser'),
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
  /** Turns an open tag into a self-closed one. */
  SelfClosing: token<SelfClosingService>('editor.self-closing'),
  /** Read the model of the document graph. */
  ReferenceIndex: token<ReferenceIndexPort>('editor.reference-index'),
  /** Document persistence. */
  Documents: token<DocumentRepository>('editor.documents'),
  /** Tree view projection. */
  Outline: token<OutlineBuilder>('editor.outline'),
  /** Tag pairing used for closing-tag highlighting. */
  TagMatcher: token<TagMatching>('editor.tag-matcher'),
} as const
