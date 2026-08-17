// noinspection TypeScriptRedundantGenericType

import type { Result } from '@xmled/common'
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

/**
 * Turns source text into a tolerant syntax tree.
 */
export interface DocumentParser {
  /**
   * Parses a document, recovering from structural errors.
   *
   * @param source - Text to parse.
   * @returns The tree together with the structural diagnostics.
   */
  parse(source: string): XmlDocumentTree
}

/**
 * Rewrites a document into its canonical shape.
 */
export interface DocumentFormatter {
  /**
   * Formats a document.
   *
   * @param source - Text to format.
   * @param options - Overrides of the workspace formatting settings.
   * @returns The formatted text, or the reason formatting was refused.
   */
  format(source: string, options?: Partial<FormatOptions>): Result<string, Error>
}

/**
 * Produces completion proposals for a caret position.
 */
export interface CompletionProvider {
  /**
   * Answers one completion request.
   *
   * @param request - Document, caret, and trigger of the request.
   * @returns The proposals, the best first.
   */
  propose(request: CompletionRequest): readonly CompletionItem[]
}

/**
 * Input handed to every registered {@link DiagnosticProvider}.
 */
export interface DiagnosticInput {
  /** Identifier of the analysed document. */
  readonly documentId: DocumentId
  /** Full source of the analysed document. */
  readonly source: string
  /** Tree produced for the source. */
  readonly tree: XmlDocumentTree
  /**
   * True when the source is part of a document rather than all of it.
   *
   * A window of a large document is a *fragment*: elements opened before it and
   * closed after it are cut by the boundary, not broken. Asserting completeness
   * on one reports "missing closing tag </root>" about a document whose last
   * line is `</root>` — which is what a two-gigabyte file did (ADR 034).
   */
  readonly partial?: boolean
}

/**
 * Contributes diagnostics for a document.
 *
 * Providers are collected in the container, which lets other domains — the
 * link viewer, for instance — extend the editor without the editor knowing
 * about them.
 */
export interface DiagnosticProvider {
  /** Stable identifier of the provider. */
  readonly id: string

  /**
   * Analyzes a document.
   *
   * @param input - Document under analysis.
   * @returns The diagnostics found.
   */
  provide(input: DiagnosticInput): readonly Diagnostic[]
}

/**
 * Checks natural language written inside character data.
 */
export interface LanguageCheck {
  /**
   * Checks every text node of a document.
   *
   * @param tree - Parsed document.
   * @returns The language diagnostics found.
   */
  check(tree: XmlDocumentTree): readonly Diagnostic[]
}

/**
 * One rule of the language check, applied to a single stretch of prose.
 */
export interface LanguageRule {
  /** Stable identifier used as the diagnostic code. */
  readonly id: string

  /**
   * Applies the rule to one text node.
   *
   * @param text - Character data of the node.
   * @param offset - Offset of the text inside the document.
   * @returns The diagnostics found in the text.
   */
  apply(text: string, offset: number): readonly Diagnostic[]
}

/**
 * Word knowledge used by the spelling rule.
 */
export interface DictionaryPort {
  /** False when no word list is loaded, which disables spelling checks. */
  readonly enabled: boolean

  /**
   * Tests whether a word is spelled correctly.
   *
   * @param word - Lower-cased word to test.
   * @returns True when the word is accepted.
   */
  isKnown(word: string): boolean

  /**
   * Proposes corrections for a rejected word.
   *
   * @param word - Lower-cased word to correct.
   * @returns The suggested replacements, the best first.
   */
  suggest(word: string): readonly string[]
}

/**
 * Vocabulary of the workspace, derived from the documents themselves.
 */
export interface DocumentSchema {
  /** Every element name seen in the corpus, most frequent first. */
  readonly elements: readonly string[]

  /**
   * Lists the elements observed inside a given parent.
   *
   * @param parent - Name of the parent element.
   * @returns The child element names, most frequent first.
   */
  childrenOf(parent: string): readonly string[]

  /**
   * Lists the attributes observed on an element.
   *
   * @param element - Name of the element.
   * @returns The attribute names, most frequent first.
   */
  attributesOf(element: string): readonly string[]

  /**
   * Lists the values observed for an attribute.
   *
   * @param element - Name of the element.
   * @param attribute - Name of the attribute.
   * @returns The values, most frequent first.
   */
  valuesOf(element: string, attribute: string): readonly string[]
}

/**
 * Family a vocabulary observation belongs to.
 */
export type VocabularyKind = 'element' | 'child' | 'attribute' | 'value'

/**
 * One thing the editor noticed about the markup of a document.
 *
 * The shape is deliberately flat and stringly-typed: it is what the editor
 * hands to whichever index the host installed, and neither side should have to
 * know the other's model to pass it along.
 */
export interface VocabularyObservation {
  /** Family the term belongs to. */
  readonly kind: VocabularyKind
  /** Observed name or value. */
  readonly term: string
  /** Scope the term was observed in: a parent element, or `element@attribute`. */
  readonly context?: string
}

/**
 * Reads the markup vocabulary out of a document.
 */
export interface VocabularyExtractor {
  /**
   * Extracts every vocabulary observation of a document.
   *
   * @param source - Text to read.
   * @returns The observations, in document order.
   */
  extract(source: string): readonly VocabularyObservation[]
}

/**
 * Reads back the vocabulary of the whole corpus.
 *
 * Implemented over whatever index the host installed and bound in the
 * container, so completion draws on every document of the workspace while the
 * editor domain stays unaware of who is doing the indexing.
 */
export interface VocabularyIndexPort {
  /**
   * Lists the terms observed for a kind.
   *
   * @param kind - Family of terms to read.
   * @param context - Scope to restrict the answer to.
   * @returns The terms, most frequent first.
   */
  terms(kind: VocabularyKind, context?: string): readonly string[]
}

/**
 * Supplies the schema in use for a document.
 */
export interface SchemaProvider {
  /**
   * Reads the vocabulary applicable to a document.
   *
   * @param documentId - Document being edited.
   * @returns The schema to complete against.
   */
  schemaFor(documentId: DocumentId): DocumentSchema
}

/**
 * Vocabulary of the documents handled in this session.
 *
 * Kept apart from the corpus index because it is fed by the act of editing —
 * opening and saving — rather than by a scan.
 */
export interface LocalVocabulary extends SchemaProvider {
  /**
   * Teaches the session index what a document contains, replacing whatever it
   * was previously taught about that same document.
   *
   * @param documentId - Document the tree belongs to.
   * @param tree - Parsed document to learn from.
   */
  learn(documentId: DocumentId, tree: XmlDocumentTree): void
}

/**
 * Read the model of the link graph, consumed by reference completion.
 *
 * Implemented by the link-viewer domain and bound in the container, so the
 * editor never depends on that domain directly.
 */
export interface ReferenceIndexPort {
  /**
   * Lists the documents a reference may point at.
   *
   * @returns The known documents.
   */
  documents(): readonly DocumentDescriptor[]

  /**
   * Lists the anchors declared inside a document.
   *
   * @param documentId - Document to inspect.
   * @returns The `id` attribute values found in the document.
   */
  anchors(documentId: DocumentId): readonly string[]
}

/**
 * Persistence boundary for documents.
 */
export interface DocumentRepository {
  /**
   * Loads a document by identifier.
   *
   * @param id - Identifier of the document.
   * @returns The document, or `null` when it is unknown.
   */
  findById(id: DocumentId): Promise<EditorDocument | null>

  /**
   * Loads a document by path.
   *
   * @param path - Absolute path of the document.
   * @returns The document, or `null` when the path holds no document.
   */
  findByPath(path: string): Promise<EditorDocument | null>

  /**
   * Moves a windowed document's window to cover a position.
   *
   * Returns the document unchanged when it is held whole, or when the position
   * is already inside what is held — which is the common case, and the reason
   * a caller may ask on every caret move without thinking about it (ADR 034).
   *
   * @param document - Document being read.
   * @param at - Byte offset the reader has moved to.
   * @returns The document, with whatever window now covers the position.
   */
  openAt(document: EditorDocument, at: number): Promise<RevealedDocument>

  /**
   * Moves the window to a position in the *document*, in bytes.
   *
   * What {@link DocumentRepository.openAt} cannot express: a position outside
   * the held text has no offset into it, so "go to the end of a two-gigabyte
   * file" has to be said in the document's own coordinates (ADR 034).
   *
   * @param document - Document being read.
   * @param at - Byte offset in the whole document.
   * @returns The document, and where that position sits in the held text.
   */
  openAtByte(document: EditorDocument, at: number): Promise<RevealedDocument>

  /**
   * Stores the contents of a document.
   *
   * A windowed document is saved as the bytes that changed; writing its held
   * text would write the window over the whole file.
   *
   * @param document - Document to persist.
   * @returns The persisted document, marked clean.
   */
  save(document: EditorDocument): Promise<EditorDocument>

  /**
   * Lists the documents of a workspace root.
   *
   * @param root - Absolute path of the workspace root.
   * @returns The descriptors of every XML document below the root.
   */
  list(root: string): Promise<readonly DocumentDescriptor[]>
}

/**
 * Computes the outline shown by the tree view.
 */
export interface OutlineBuilder {
  /**
   * Builds the outline of a document.
   *
   * @param tree - Parsed document.
   * @returns The root outline nodes.
   */
  build(tree: XmlDocumentTree): readonly OutlineNode[]
}

/**
 * Pairs opening and closing tags.
 */
export interface TagMatching {
  /**
   * Finds the tag pair surrounding a caret.
   *
   * @param tree - Parsed document.
   * @param offset - Caret offset.
   * @returns The matched pair, or `null` when the caret sits outside a tag.
   */
  match(tree: XmlDocumentTree, offset: number): TagMatch | null
}

/**
 * A document, and where in its held text a position now sits.
 *
 * Moving the window replaces the text, so an offset into the old text means
 * nothing afterwards. Returning both keeps the reader where they were looking
 * instead of dropping them at the start of whatever was just loaded (ADR 034).
 */
export interface RevealedDocument {
  /** The document, with whatever part now covers the position. */
  readonly document: EditorDocument
  /** The position, as an offset into {@link EditorDocument.content}. */
  readonly at: number
}

/**
 * The handle long work reports through, and interleaves with the host through.
 *
 * Declared here rather than imported for the same reason {@link RangedStorage}
 * is: this is what the editing domain *needs* — somewhere to say how far it has
 * got, a way to be told to stop, and a way to let the window paint. Whether
 * that is drawn as a status bar, a spinner or nothing at all is not the
 * domain's business (ADR 036).
 */
export interface WorkProgress {
  /**
   * Reports how far the work has got.
   *
   * @param fraction - Position from zero to one.
   * @param detail - What it is doing right now, if that helps.
   */
  advance(fraction: number, detail?: string): void

  /** True once someone has asked the work to stop. */
  readonly stopped: boolean

  /**
   * Hands control back to the host, so it can paint.
   *
   * @returns A promise resolved once the host has had the floor.
   */
  pause(): Promise<void>
}

/**
 * Somewhere to run work too long to do behind a frozen window.
 *
 * A document of two gigabytes cannot be searched, counted or corrected between
 * two frames. The domain still owns *what* the work is; this is only where it
 * says the work is happening.
 */
export interface LongWork {
  /**
   * Runs a piece of work where the user can see it.
   *
   * @param title - What the work is, in the user's words.
   * @param work - The work, given a handle to report through.
   * @returns Whatever the work returns.
   */
  run<T>(title: string, work: (progress: WorkProgress) => Promise<T>): Promise<T>
}

/**
 * Storage that can serve part of a file.
 *
 * Declared here rather than imported from the storage domain because this is
 * what the editor *needs*, not what storage happens to offer: four operations,
 * no folders, no intents. The configuration layer adapts one to the other,
 * which is the only place that knows both (ADR 034).
 */
export interface RangedStorage {
  /** What the storage behind it can do. */
  readonly capabilities: { readonly ranges: boolean }

  /**
   * Measures a file without reading it.
   *
   * @param path - File to measure.
   * @returns Its length in bytes.
   */
  measure(path: string): Promise<number>

  /**
   * Reads part of a file.
   *
   * @param path - File to read.
   * @param start - Offset to read from, in bytes.
   * @param end - Offset to read to, exclusive.
   * @returns The text of that range.
   */
  readRange(path: string, start: number, end: number): Promise<string>

  /**
   * Replaces part of a file, leaving the rest untouched.
   *
   * @param path - File to change.
   * @param start - Offset to replace from, in bytes.
   * @param end - Offset to replace to, exclusive.
   * @param text - Text to put in its place.
   */
  replaceRange(path: string, start: number, end: number, text: string): Promise<void>
}
