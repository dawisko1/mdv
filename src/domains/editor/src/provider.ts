import {
  asText,
  CoreTokens,
  Registry,
  type Container,
  type MutableContainer,
  type ServiceProvider,
} from '@xmled/ioc'
import { asRootPort, type WorkspaceRootPort } from '@xmled/common'
import type {
  DiagnosticProvider,
  LanguageRule,
  LongWork,
  RangedStorage,
  WorkProgress,
} from './contracts'
import { defaultFormatOptions, type FormatOptions } from './model'
import { EditorTokens } from './tokens'
import { EditorFacade } from './facade/editor-facade'
import { MisspellingDictionary } from './dictionary/misspelling-dictionary'
import { FileDocumentRepository } from './repositories/file-document-repository'
import { CompletionService } from './services/completion-service'
import {
  DiagnosticService,
  LanguageDiagnosticProvider,
  SyntaxDiagnosticProvider,
} from './services/diagnostic-service'
import { FoldingService } from './services/folding-service'
import { IndexedSchemaProvider } from './services/indexed-schema-provider'
import { LanguageChecker } from './services/language-checker'
import { NullReferenceIndex } from './services/null-reference-index'
import { NullVocabularyIndex } from './services/null-vocabulary-index'
import { OutlineService } from './services/outline-service'
import { QuickFixService } from './services/quick-fix-service'
import { SelfClosingService } from './services/self-closing-service'
import { TagMatcher } from './services/tag-matcher'
import { WorkspaceSchemaProvider } from './services/workspace-schema-provider'
import { XmlFormatter } from './services/xml-formatter'
import { XmlParser } from './services/xml-parser'
import { LargeDocumentService } from './services/large-document-service'
import { DocumentPassService } from './services/document-pass-service'
import { LineIndexService } from './services/line-index-service'
import { DocumentSearchService } from './services/document-search-service'
import { DocumentCorrectionService } from './services/document-correction-service'
import { DocumentMetricsService } from './services/document-metrics-service'
import { DocumentDiagnosticService } from './services/document-diagnostic-service'
import { XmlScanner } from './services/xml-scanner'
import { XmlVocabularyExtractor } from './services/xml-vocabulary-extractor'
import {
  ArticleRule,
  CapitalisationRule,
  RepeatedWordRule,
  SpellingRule,
} from './services/language-rules'

/**
 * Settings of the host application give the editor domain.
 */
export interface EditorProviderOptions {
  /**
   * Workspace every document identifier is relative to.
   *
   * A port rather than a path so the domain follows a workspace that is opened
   * later; a host that only ever opens one may still pass the path.
   */
  readonly workspaceRoot: string | WorkspaceRootPort
  /** Formatting settings, defaulted when absent. */
  readonly formatOptions?: FormatOptions
}

/**
 * Registers the editor domain in the container.
 *
 * This is the only file naming a concrete editor service; everything else
 * depends on the tokens declared in {@link EditorTokens}.
 */
export class EditorServiceProvider implements ServiceProvider {
  /** {@inheritDoc ServiceProvider.name} */
  public readonly name = 'editor'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: EditorProviderOptions) {}

  /** {@inheritDoc ServiceProvider.register} */
  public register(container: MutableContainer): void {
    this.registerAnalysis(container)
    this.registerLanguage(container)
    this.registerCompletion(container)
    this.registerPersistence(container)
    this.registerFacade(container)
    this.registerLargeDocuments(container)
    this.offerCapabilities(container)
  }

  /**
   * Binds the service that opens documents too large to hold.
   *
   * Resolved lazily against whatever ranged storage the host bound; a host that
   * bound none gets a service that answers "read it whole" to everything, which
   * is the correct answer for a storage with no ranges (ADR 034).
   */
  private registerLargeDocuments(container: MutableContainer): void {
    container.singleton(
      EditorTokens.LargeDocuments,
      (c) =>
        new LargeDocumentService(
          c.has(EditorTokens.RangedStorage)
            ? c.resolve(EditorTokens.RangedStorage)
            : WITHOUT_RANGES,
        ),
    )
    container.singleton(EditorTokens.Pass, (c) => new DocumentPassService(rangedStorageOf(c)))
    container.singleton(
      EditorTokens.DocumentSearch,
      (c) => new DocumentSearchService(c.resolve(EditorTokens.Pass)),
    )
    container.singleton(
      EditorTokens.DocumentMetrics,
      (c) =>
        new DocumentMetricsService(
          c.resolve(EditorTokens.Pass),
          c.has(EditorTokens.LongWork) ? c.resolve(EditorTokens.LongWork) : UNREPORTED,
        ),
    )
    container.singleton(
      EditorTokens.DocumentDiagnostics,
      (c) =>
        new DocumentDiagnosticService(
          c.resolve(EditorTokens.Pass),
          (documentId, source) =>
            // Checked as a fragment: a piece of a document is closed outside
            // itself, and reporting that would fill the list with problems the
            // document does not have (ADR 034).
            c.resolve(EditorTokens.Diagnostics).collect({
              documentId,
              source,
              tree: c.resolve(EditorTokens.Parser).parse(source),
              partial: true,
            }),
          c.has(EditorTokens.LongWork) ? c.resolve(EditorTokens.LongWork) : UNREPORTED,
        ),
    )
    container.singleton(
      EditorTokens.Corrections,
      (c) =>
        new DocumentCorrectionService(rangedStorageOf(c), (documentId, source) =>
          // Corrected as a fragment: a piece of a document is closed outside
          // itself, and reporting that as a broken element would have every
          // sweep 'fixing' structure that was never wrong (ADR 034).
          c.resolve(EditorTokens.QuickFixes).fixAll({
            documentId,
            source,
            tree: c.resolve(EditorTokens.Parser).parse(source),
            partial: true,
          }),
        ),
    )
    container.singleton(
      EditorTokens.Lines,
      (c) =>
        new LineIndexService(
          rangedStorageOf(c),
          c.resolve(EditorTokens.Pass),
          // A host that bound nowhere to report long work still counts lines;
          // it just does so without saying anything, which is what an
          // application with no status bar wants (ADR 036).
          c.has(EditorTokens.LongWork) ? c.resolve(EditorTokens.LongWork) : UNREPORTED,
        ),
    )
  }

  /**
   * States what this domain can be asked to do.
   *
   * Declared by the domain that owns the intents rather than listed centrally,
   * so an application that installs the editor gains them and one that does
   * not offers nothing (ADR 033).
   */
  private offerCapabilities(container: MutableContainer): void {
    const editor = (): EditorFacade => container.resolve(EditorTokens.Facade)

    container.capability({
      id: 'editor.outline',
      summary: 'Lists the element structure of an XML document.',
      inputs: [{ name: 'source', summary: 'XML text', type: 'string', required: true }],
      invoke: async (input) => editor().outlineOf(asText(input.source)),
    })
    container.capability({
      id: 'editor.diagnose',
      summary: 'Reports what is wrong with an XML document.',
      inputs: [
        {
          name: 'documentId',
          summary: 'Identifier of the document',
          type: 'string',
          required: true,
        },
        { name: 'source', summary: 'XML text', type: 'string', required: true },
      ],
      invoke: async (input) => editor().diagnose(asText(input.documentId), asText(input.source)),
    })
    container.capability({
      id: 'editor.format',
      summary: 'Reformats an XML document, leaving its meaning unchanged.',
      inputs: [{ name: 'source', summary: 'XML text', type: 'string', required: true }],
      invoke: async (input) => {
        const formatted = editor().format(asText(input.source))
        return formatted.ok ? formatted.value : asText(input.source)
      },
    })
    container.capability({
      id: 'editor.fixAll',
      summary: 'Applies every fix the document can be corrected with automatically.',
      inputs: [
        {
          name: 'documentId',
          summary: 'Identifier of the document',
          type: 'string',
          required: true,
        },
        { name: 'source', summary: 'XML text', type: 'string', required: true },
      ],
      invoke: async (input) => editor().fixAll(asText(input.documentId), asText(input.source)),
    })
  }

  /** {@inheritDoc ServiceProvider.boot} */
  public boot(container: Container): void {
    const providers = container.resolve(EditorTokens.DiagnosticProviders)
    providers.add(new SyntaxDiagnosticProvider())
    providers.add(new LanguageDiagnosticProvider(container.resolve(EditorTokens.LanguageCheck)))
  }

  /** Binds parsing, formatting, and the projections built on top of them. */
  private registerAnalysis(container: MutableContainer): void {
    container.value(EditorTokens.FormatOptions, this.options.formatOptions ?? defaultFormatOptions)
    container.singleton(EditorTokens.Parser, () => new XmlParser(new XmlScanner()))
    container.singleton(
      EditorTokens.Formatter,
      (c) =>
        new XmlFormatter(c.resolve(EditorTokens.Parser), c.resolve(EditorTokens.FormatOptions)),
    )
    container.singleton(EditorTokens.Outline, () => new OutlineService())
    container.singleton(EditorTokens.TagMatcher, () => new TagMatcher())
    container.singleton(EditorTokens.Folding, () => new FoldingService())
    container.singleton(EditorTokens.SelfClosing, () => new SelfClosingService())
    container.singleton(
      EditorTokens.QuickFixes,
      (c) => new QuickFixService(c.resolve(EditorTokens.Diagnostics)),
    )
  }

  /** Binds the language check and its replaceable word knowledge. */
  private registerLanguage(container: MutableContainer): void {
    container.singleton(EditorTokens.Dictionary, () => new MisspellingDictionary())
    container.singleton<readonly LanguageRule[]>(EditorTokens.LanguageRules, (c) => [
      new SpellingRule(c.resolve(EditorTokens.Dictionary)),
      new RepeatedWordRule(),
      new CapitalisationRule(),
      new ArticleRule(),
    ])
    container.singleton(
      EditorTokens.LanguageCheck,
      (c) => new LanguageChecker(c.resolve(EditorTokens.LanguageRules)),
    )
    container.singleton(EditorTokens.DiagnosticProviders, () => new Registry<DiagnosticProvider>())
    container.singleton(
      EditorTokens.Diagnostics,
      (c) => new DiagnosticService(c.resolve(EditorTokens.DiagnosticProviders)),
    )
  }

  /** Binds completion and the vocabulary it draws from. */
  private registerCompletion(container: MutableContainer): void {
    container.singleton(EditorTokens.SchemaIndex, () => new IndexedSchemaProvider())
    container.singleton(EditorTokens.VocabularyIndex, () => new NullVocabularyIndex())
    container.singleton(
      EditorTokens.Vocabulary,
      (c) => new XmlVocabularyExtractor(c.resolve(EditorTokens.Parser)),
    )
    container.singleton(
      EditorTokens.Schema,
      (c) =>
        new WorkspaceSchemaProvider(
          c.resolve(EditorTokens.SchemaIndex),
          c.resolve(EditorTokens.VocabularyIndex),
        ),
    )
    container.singleton(EditorTokens.ReferenceIndex, () => new NullReferenceIndex())
    container.singleton(
      EditorTokens.Completion,
      (c) =>
        new CompletionService(
          c.resolve(EditorTokens.Parser),
          c.resolve(EditorTokens.Schema),
          c.resolve(EditorTokens.ReferenceIndex),
        ),
    )
  }

  /** Binds document storage. */
  private registerPersistence(container: MutableContainer): void {
    container.singleton(
      EditorTokens.Documents,
      (c) =>
        new FileDocumentRepository(
          c.resolve(CoreTokens.FileSystem),
          asRootPort(this.options.workspaceRoot),
          c.resolve(EditorTokens.LargeDocuments),
          c.resolve(EditorTokens.Lines),
          c.resolve(EditorTokens.DocumentMetrics),
        ),
    )
  }

  /** Binds the facade the views consume. */
  private registerFacade(container: MutableContainer): void {
    container.singleton(
      EditorTokens.Facade,
      (c) =>
        new EditorFacade(
          c.resolve(EditorTokens.Parser),
          c.resolve(EditorTokens.Formatter),
          c.resolve(EditorTokens.Completion),
          c.resolve(EditorTokens.Diagnostics),
          c.resolve(EditorTokens.TagMatcher),
          c.resolve(EditorTokens.Outline),
          c.resolve(EditorTokens.Documents),
          c.resolve(EditorTokens.SchemaIndex),
          c.resolve(EditorTokens.QuickFixes),
          c.resolve(EditorTokens.Folding),
          c.resolve(EditorTokens.SelfClosing),
          c.resolve(EditorTokens.Vocabulary),
          c.resolve(EditorTokens.Lines),
          c.resolve(EditorTokens.DocumentSearch),
          c.resolve(EditorTokens.Corrections),
          c.resolve(EditorTokens.DocumentMetrics),
          c.resolve(EditorTokens.DocumentDiagnostics),
          c.has(EditorTokens.LongWork) ? c.resolve(EditorTokens.LongWork) : UNREPORTED,
        ),
    )
  }
}

/**
 * The storage a host without ranges effectively has.
 *
 * Answering honestly rather than throwing: every document is read whole, which
 * is what a storage serving whole documents can do.
 */
function rangedStorageOf(container: Container): RangedStorage {
  return container.has(EditorTokens.RangedStorage)
    ? container.resolve(EditorTokens.RangedStorage)
    : WITHOUT_RANGES
}

/**
 * Where long work is reported when the host offered nowhere.
 *
 * The work still runs and still yields; nothing watches it. An application
 * without a status bar is a normal application, and refusing to count lines
 * because nobody is looking would be an odd way to say so.
 */
const UNREPORTED: LongWork = {
  run: <T>(_title: string, work: (progress: WorkProgress) => Promise<T>): Promise<T> =>
    work({
      advance: () => undefined,
      stopped: false,
      pause: () => Promise.resolve(),
    }),
}

const WITHOUT_RANGES: RangedStorage = {
  capabilities: { ranges: false },
  measure: () => Promise.resolve(0),
  readRange: () => Promise.resolve(''),
  replaceRange: () => Promise.resolve(),
}
