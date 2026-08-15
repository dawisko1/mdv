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
  OutlineBuilder,
  ReferenceIndexPort,
  SchemaProvider,
  TagMatching,
} from './contracts'
import type { FormatOptions } from './model'
import type { EditorFacade } from './facade/editor-facade'
import type { DiagnosticService } from './services/diagnostic-service'
import type { IndexedSchemaProvider } from './services/indexed-schema-provider'

/**
 * Abstractions the editor domain publishes to the container.
 */
export const EditorTokens = {
  /** Facade consumed by every view. */
  Facade: token<EditorFacade>('editor.facade'),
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
  /** Vocabulary index driving completion. */
  Schema: token<SchemaProvider>('editor.schema'),
  /** Concrete index, exposed so the facade can teach it. */
  SchemaIndex: token<IndexedSchemaProvider>('editor.schema-index'),
  /** Read the model of the document graph. */
  ReferenceIndex: token<ReferenceIndexPort>('editor.reference-index'),
  /** Document persistence. */
  Documents: token<DocumentRepository>('editor.documents'),
  /** Tree view projection. */
  Outline: token<OutlineBuilder>('editor.outline'),
  /** Tag pairing used for closing-tag highlighting. */
  TagMatcher: token<TagMatching>('editor.tag-matcher'),
} as const
