import type {
  CompletionProvider,
  DocumentParser,
  DocumentSchema,
  ReferenceIndexPort,
  SchemaProvider,
} from '../contracts'
import {
  inlineLinkBetween,
  markdownExtensionOf,
  type CompletionContext,
  type CompletionItem,
  type CompletionRequest,
} from '../model'
import { analyzeCompletionContext } from './completion-context'

const MAX_ITEMS = 40

/** Languages offered after a fence even before the corpus has used them. */
const COMMON_LANGUAGES = [
  'bash',
  'css',
  'html',
  'java',
  'javascript',
  'json',
  'markdown',
  'mermaid',
  'python',
  'sql',
  'typescript',
  'xml',
  'yaml',
]

/**
 * Answers completion requests from the workspace.
 *
 * Link targets come from the link index, which another domain supplies through
 * {@link ReferenceIndexPort}; languages and tags come from the corpus through a
 * {@link SchemaProvider}; anchors within the document come from its own
 * headings.
 */
export class CompletionService implements CompletionProvider {
  /**
   * Creates the service.
   *
   * @param parser - Parser used to read the headings of the document.
   * @param schemas - Supplies the vocabulary of a document.
   * @param references - Read model of the document graph.
   */
  public constructor(
    private readonly parser: DocumentParser,
    private readonly schemas: SchemaProvider,
    private readonly references: ReferenceIndexPort,
  ) {}

  /** {@inheritDoc CompletionProvider.propose} */
  public propose(request: CompletionRequest): readonly CompletionItem[] {
    const context = analyzeCompletionContext(request.source, request.offset)
    const schema = this.schemas.schemaFor(request.documentId)
    return this.proposeFor(context, schema, request)
      .filter((item) => matches(item.label, prefixOf(context)))
      .sort((left, right) => right.score - left.score || left.label.localeCompare(right.label))
      .slice(0, MAX_ITEMS)
  }

  /** Dispatches on the context of the caret. */
  private proposeFor(
    context: CompletionContext,
    schema: DocumentSchema,
    request: CompletionRequest,
  ): CompletionItem[] {
    switch (context.kind) {
      case 'document':
        return this.proposeDocuments(context, request)
      case 'local-anchor':
        return this.proposeLocalAnchors(context, request)
      case 'language':
        return this.proposeTerms(context, unique(schema.languages, COMMON_LANGUAGES), 'language')
      case 'tag':
        return this.proposeTerms(context, schema.tags, 'tag')
      default:
        return []
    }
  }

  /** Proposes `doc` and `doc#anchor`, written the way the link being typed is. */
  private proposeDocuments(
    context: Extract<CompletionContext, { kind: 'document' }>,
    request: CompletionRequest,
  ): CompletionItem[] {
    const write = (id: string, path: string): string =>
      context.style === 'wiki'
        ? id
        : inlineLinkBetween(request.documentId, id, markdownExtensionOf(path))
    // Closed for the author unless something already closed it: an editor that
    // auto-closes brackets has, and a second `]]` would be a typo we made.
    const closer = context.style === 'wiki' ? ']]' : ')'
    const close = request.source.startsWith(closer, request.offset) ? '' : closer
    const items: CompletionItem[] = []
    for (const document of this.references.documents()) {
      if (document.id === request.documentId && context.style === 'inline') {
        continue
      }
      const target = write(document.id, document.path)
      items.push({
        label: target,
        kind: 'reference',
        detail: document.title,
        insertText: `${target}${close}`,
        replaceRange: context.replaceRange,
        score: 100,
      })
      for (const anchor of this.references.anchors(document.id)) {
        items.push({
          label: `${target}#${anchor}`,
          kind: 'anchor',
          detail: `heading in ${document.title}`,
          insertText: `${target}#${anchor}${close}`,
          replaceRange: context.replaceRange,
          score: 90,
        })
      }
    }
    return items
  }

  /** Proposes the headings of the document being edited. */
  private proposeLocalAnchors(
    context: Extract<CompletionContext, { kind: 'local-anchor' }>,
    request: CompletionRequest,
  ): CompletionItem[] {
    return this.parser.parse(request.source).headings.map((heading, index) => ({
      label: heading.slug,
      kind: 'anchor',
      detail: heading.text,
      insertText: heading.slug,
      replaceRange: context.replaceRange,
      score: 100 - index,
    }))
  }

  /** Proposes terms of one vocabulary, most frequent first. */
  private proposeTerms(
    context: Extract<CompletionContext, { kind: 'language' | 'tag' }>,
    terms: readonly string[],
    kind: 'language' | 'tag',
  ): CompletionItem[] {
    return terms.map((term, index) => ({
      label: term,
      kind,
      detail: kind === 'tag' ? 'tag in workspace' : 'code block language',
      insertText: term,
      replaceRange: context.replaceRange,
      score: 100 - index,
    }))
  }
}

/** Concatenates two lists, keeping the first occurrence of each term. */
function unique(first: readonly string[], second: readonly string[]): readonly string[] {
  return [...new Set([...first, ...second])]
}

/** Reads the typed prefix carried by any context. */
function prefixOf(context: CompletionContext): string {
  return context.kind === 'none' ? '' : context.prefix
}

/** Case-insensitive substring match used to filter proposals. */
function matches(label: string, prefix: string): boolean {
  return prefix.length === 0 || label.toLowerCase().includes(prefix.toLowerCase())
}
