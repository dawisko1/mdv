// noinspection TypeScriptRedundantGenericType

import type { Result } from '@xmled/common'
import type {
  CompletionProvider,
  DocumentFormatter,
  DocumentParser,
  DocumentRepository,
  OutlineBuilder,
  TagMatching,
} from '../contracts'
import type {
  CompletionItem,
  CompletionRequest,
  Diagnostic,
  DocumentDescriptor,
  DocumentId,
  EditorDocument,
  FormatOptions,
  OutlineNode,
  TagMatch,
  XmlDocumentTree,
} from '../model'
import type { DiagnosticService } from '../services/diagnostic-service'
import type { IndexedSchemaProvider } from '../services/indexed-schema-provider'

const CACHE_SIZE = 8

/**
 * Single entry point of the editor domain.
 *
 * Views depend on this facade and on the domain models only; every service
 * behind it is resolved through the container and can be replaced without the
 * view noticing.
 */
export class EditorFacade {
  private readonly trees = new Map<string, XmlDocumentTree>()

  /**
   * Creates the facade.
   *
   * @param parser - Produces syntax trees.
   * @param formatter - Implements the auto-format command.
   * @param completion - Answers completion requests.
   * @param diagnostics - Aggregates diagnostics from every provider.
   * @param tags - Pairs opening and closing tags.
   * @param outline - Builds the tree view model.
   * @param documents - Loads and stores documents.
   * @param schema - Vocabulary index fed on open and save.
   */
  public constructor(
    private readonly parser: DocumentParser,
    private readonly formatter: DocumentFormatter,
    private readonly completion: CompletionProvider,
    private readonly diagnostics: DiagnosticService,
    private readonly tags: TagMatching,
    private readonly outline: OutlineBuilder,
    private readonly documents: DocumentRepository,
    private readonly schema: IndexedSchemaProvider,
  ) {}

  /**
   * Parses a document, reusing the tree of an unchanged source.
   *
   * @param source - Text to parse.
   * @returns The syntax tree.
   */
  public parse(source: string): XmlDocumentTree {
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
   * @returns The diagnostics, ordered by position.
   */
  public diagnose(documentId: DocumentId, source: string): readonly Diagnostic[] {
    return this.diagnostics.collect({ documentId, source, tree: this.parse(source) })
  }

  /**
   * Finds the tag pair surrounding a caret.
   *
   * @param source - Document text.
   * @param offset - Caret offset.
   * @returns The matched pair, or `null` when the caret sits outside a tag.
   */
  public matchTag(source: string, offset: number): TagMatch | null {
    return this.tags.match(this.parse(source), offset)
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
      this.schema.learn(this.parse(document.content))
    }
    return document
  }

  /**
   * Stores a document and refreshes its vocabulary.
   *
   * @param document - Document to persist.
   * @returns The persisted document, marked clean.
   */
  public async save(document: EditorDocument): Promise<EditorDocument> {
    const saved = await this.documents.save(document)
    this.schema.learn(this.parse(saved.content))
    return saved
  }

  /**
   * Lists the documents of a workspace root.
   *
   * @param root - Absolute path of the workspace root.
   * @returns The descriptors of every XML document below the root.
   */
  public list(root: string): Promise<readonly DocumentDescriptor[]> {
    return this.documents.list(root)
  }

  /** Stores a tree, dropping the oldest entry when the cache is full. */
  private remember(source: string, tree: XmlDocumentTree): void {
    if (this.trees.size >= CACHE_SIZE) {
      const oldest = this.trees.keys().next()
      if (!oldest.done) {
        this.trees.delete(oldest.value)
      }
    }
    this.trees.set(source, tree)
  }
}
