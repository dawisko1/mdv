import { containsOffset } from '@xmled/common'
import type {
  CompletionProvider,
  DocumentParser,
  DocumentSchema,
  ReferenceIndexPort,
  SchemaProvider,
} from '../contracts'
import type {
  CompletionContext,
  CompletionItem,
  CompletionRequest,
  XmlDocumentTree,
} from '../model'
import { analyzeCompletionContext } from './completion-context'

const MAX_ITEMS = 40

/**
 * Answers completion requests from the vocabulary of the workspace.
 *
 * Element and attribute proposals come from the corpus through a
 * {@link SchemaProvider}; `<reference to="…" />` targets come from the link
 * index, which another domain supplies through {@link ReferenceIndexPort}.
 */
export class CompletionService implements CompletionProvider {
  /**
   * Creates the service.
   *
   * @param parser - Parser used to locate the enclosing element.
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
    const items = this.proposeFor(context, schema, request)
    return items
      .filter((item) => matches(item.label, prefixOf(context)))
      .sort((left, right) => right.score - left.score || left.label.localeCompare(right.label))
      .slice(0, MAX_ITEMS)
  }

  /** Dispatches on the grammatical context of the caret. */
  private proposeFor(
    context: CompletionContext,
    schema: DocumentSchema,
    request: CompletionRequest,
  ): CompletionItem[] {
    switch (context.kind) {
      case 'element-name':
        return this.proposeElements(context, schema, request)
      case 'attribute-name':
        return this.proposeAttributes(context, schema)
      case 'attribute-value':
        return this.proposeValues(context, schema)
      default:
        return []
    }
  }

  /** Proposes children of the enclosing element, then the whole vocabulary. */
  private proposeElements(
    context: Extract<CompletionContext, { kind: 'element-name' }>,
    schema: DocumentSchema,
    request: CompletionRequest,
  ): CompletionItem[] {
    const parent = this.enclosingElementName(
      this.parser.parse(request.source),
      context.replaceRange.start,
    )
    const children = parent ? schema.childrenOf(parent) : []
    const proposals = rank(children, 100, `child of <${parent ?? ''}>`).concat(
      rank(schema.elements, 50, 'in workspace'),
    )
    const items = dedupe(proposals).map<CompletionItem>((entry) => ({
      label: entry.label,
      kind: 'element',
      detail: entry.detail,
      insertText: entry.label,
      replaceRange: context.replaceRange,
      score: entry.score,
    }))
    items.push({
      label: 'reference',
      kind: 'snippet',
      detail: 'link to another document',
      insertText: 'reference to="" />',
      cursorOffset: 'reference to="'.length,
      replaceRange: context.replaceRange,
      score: 120,
    })
    return items
  }

  /** Proposes attributes observed on the element being edited. */
  private proposeAttributes(
    context: Extract<CompletionContext, { kind: 'attribute-name' }>,
    schema: DocumentSchema,
  ): CompletionItem[] {
    // An attribute may appear once per element, so anything already written on
    // this tag is not a proposal — it is a mistake waiting to be made.
    const taken = new Set(context.present)
    return rank(schema.attributesOf(context.element), 100, `on <${context.element}>`)
      .filter((entry) => !taken.has(entry.label))
      .map((entry) => ({
        label: entry.label,
        kind: 'attribute',
        detail: entry.detail,
        insertText: `${entry.label}=""`,
        cursorOffset: entry.label.length + 2,
        replaceRange: context.replaceRange,
        score: entry.score,
      }))
  }

  /** Proposes values, switching to link targets inside `reference/@to`. */
  private proposeValues(
    context: Extract<CompletionContext, { kind: 'attribute-value' }>,
    schema: DocumentSchema,
  ): CompletionItem[] {
    if (context.element === 'reference' && context.attribute === 'to') {
      return this.proposeReferenceTargets(context)
    }
    return rank(schema.valuesOf(context.element, context.attribute), 100, 'seen in workspace').map(
      (entry) => ({
        label: entry.label,
        kind: 'value',
        detail: entry.detail,
        insertText: entry.label,
        replaceRange: context.replaceRange,
        score: entry.score,
      }),
    )
  }

  /** Proposes `doc` and `doc#anchor` targets from the link index. */
  private proposeReferenceTargets(
    context: Extract<CompletionContext, { kind: 'attribute-value' }>,
  ): CompletionItem[] {
    const items: CompletionItem[] = []
    for (const document of this.references.documents()) {
      items.push({
        label: document.id,
        kind: 'reference',
        detail: document.title,
        insertText: document.id,
        replaceRange: context.replaceRange,
        score: 100,
      })
      for (const anchor of this.references.anchors(document.id)) {
        items.push({
          label: `${document.id}#${anchor}`,
          kind: 'reference',
          detail: `anchor in ${document.title}`,
          insertText: `${document.id}#${anchor}`,
          replaceRange: context.replaceRange,
          score: 90,
        })
      }
    }
    return items
  }

  /** Names the element the caret is nested in, if any. */
  private enclosingElementName(tree: XmlDocumentTree, offset: number): string | null {
    let name: string | null = null
    let depth = -1
    for (const element of tree.elements) {
      if (containsOffset(element.range, offset) && element.depth > depth) {
        name = element.name
        depth = element.depth
      }
    }
    return name
  }
}

interface RankedLabel {
  readonly label: string
  readonly detail: string
  readonly score: number
}

/** Turns an ordered label list into scored proposals. */
function rank(labels: readonly string[], base: number, detail: string): RankedLabel[] {
  return labels.map((label, index) => ({ label, detail, score: base - index }))
}

/** Keeps the highest scoring entry of each label. */
function dedupe(entries: readonly RankedLabel[]): RankedLabel[] {
  const best = new Map<string, RankedLabel>()
  for (const entry of entries) {
    const previous = best.get(entry.label)
    if (!previous || previous.score < entry.score) {
      best.set(entry.label, entry)
    }
  }
  return [...best.values()]
}

/** Reads the typed prefix carried by any context. */
function prefixOf(context: CompletionContext): string {
  return context.kind === 'none' ? '' : context.prefix
}

/** Case-insensitive prefix and substring match used to filter proposals. */
function matches(label: string, prefix: string): boolean {
  return prefix.length === 0 || label.toLowerCase().includes(prefix.toLowerCase())
}
