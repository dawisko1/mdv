import {
  CoreTokens,
  Registry,
  type Container,
  type MutableContainer,
  type ServiceProvider,
} from '@xmled/ioc'
import { asRootPort, type WorkspaceRootPort } from '@xmled/common'
import type { DiagnosticProvider, LanguageRule } from './contracts'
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
        ),
    )
  }
}
