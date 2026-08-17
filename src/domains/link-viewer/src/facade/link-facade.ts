import { Emitter, type Observable } from '@xmled/common'
import type {
  DocumentDescriptor,
  DocumentId,
  DocumentParser,
  DocumentRepository,
} from '@xmled/editor'
import type { GraphAssembler, GraphLayoutPort, LinkRepository, ReferenceReader } from '../contracts'
import type { DocumentGraph, DocumentReference, GraphLayout } from '../model'

/**
 * Single entry point of the link viewer domain.
 *
 * Holds the index of the workspace, answers graph queries, and notifies the
 * view whenever the index changes.
 */
export class LinkFacade {
  private readonly changed = new Emitter<void>()

  /**
   * Creates the facade.
   *
   * @param parser - Parser used to read documents.
   * @param documents - Document storage, borrowed from the editor domain.
   * @param reader - Extracts references and anchors.
   * @param assembler - Builds the graph from the index.
   * @param layoutPort - Places the graph nodes on a plane.
   * @param links - Index of the workspace.
   */
  public constructor(
    private readonly parser: DocumentParser,
    private readonly documents: DocumentRepository,
    private readonly reader: ReferenceReader,
    private readonly assembler: GraphAssembler,
    private readonly layoutPort: GraphLayoutPort,
    private readonly links: LinkRepository,
  ) {}

  /** Notifies subscribers whenever the index changed. */
  public get changes(): Observable<void> {
    return this.changed
  }

  /**
   * Indexes every document below a workspace root.
   *
   * Replaces the index rather than adding to it: a sweep states what the
   * workspace contains, and keeping what a previous root contributed drew two
   * workspaces as one graph, with no way to get back to either.
   *
   * @param root - Absolute path of the workspace root.
   */
  public async indexWorkspace(root: string): Promise<void> {
    this.links.clear()
    for (const descriptor of await this.documents.list(root)) {
      const document = await this.documents.findByPath(descriptor.path)
      if (document) {
        this.record(descriptor, document.content)
      }
    }
    this.changed.emit()
  }

  /**
   * Re-indexes one document, typically after an edit or a save.
   *
   * @param descriptor - Identity of the document.
   * @param source - Current text of the document.
   */
  public update(descriptor: DocumentDescriptor, source: string): void {
    this.record(descriptor, source)
    this.changed.emit()
  }

  /**
   * Re-indexes one document by path, reading it back from storage.
   *
   * This is what the graph does when it hears that a file appeared or moved:
   * the announcement carries a path, not the text.
   *
   * @param path - Absolute path of the document.
   */
  public async refresh(path: string): Promise<void> {
    const document = await this.documents.findByPath(path)
    if (!document) {
      return
    }
    this.record({ id: document.id, path: document.path, title: document.title }, document.content)
    this.changed.emit()
  }

  /**
   * Drops a document from the index.
   *
   * @param id - Identifier of the document.
   */
  public forget(id: DocumentId): void {
    this.links.remove(id)
    this.changed.emit()
  }

  /**
   * Drops a document from the index, given where it lived.
   *
   * An announcement carries a path, and how a path becomes an identifier is
   * the repository's business — it depends on the workspace root. Looking the
   * document up by the path it was indexed under keeps that derivation in one
   * place instead of copying it into every subscriber.
   *
   * @param path - Absolute path the document lived at.
   */
  public forgetPath(path: string): void {
    const target = normalise(path)
    const found = this.links.all().find((entry) => normalise(entry.descriptor.path) === target)
    if (found) {
      this.forget(found.descriptor.id)
    }
  }

  /**
   * Builds the current graph.
   *
   * @returns Nodes and edges, with broken edges marked.
   */
  public graph(): DocumentGraph {
    return this.assembler.build(this.links.all())
  }

  /**
   * Lays the current graph out.
   *
   * @param width - Width of the target area.
   * @param height - Height of the target area.
   * @returns The position of every node.
   */
  public layout(width: number, height: number): GraphLayout {
    return this.layoutPort.layout(this.graph(), width, height)
  }

  /**
   * Lists the references written in a document.
   *
   * @param id - Identifier of the document.
   * @returns The outgoing references.
   */
  public referencesOf(id: DocumentId): readonly DocumentReference[] {
    return this.links.get(id)?.references ?? []
  }

  /**
   * Lists the references pointing at a document.
   *
   * @param id - Identifier of the document.
   * @returns The incoming references.
   */
  public backlinksOf(id: DocumentId): readonly DocumentReference[] {
    return this.links.all().flatMap((entry) => entry.references.filter((item) => item.to === id))
  }

  /**
   * Lists the anchors declared in a document.
   *
   * @param id - Identifier of the document.
   * @returns The `id` attribute values found in the document.
   */
  public anchorsOf(id: DocumentId): readonly string[] {
    return this.links.get(id)?.anchors ?? []
  }

  /**
   * Lists every indexed document.
   *
   * @returns The descriptors of the indexed documents.
   */
  public documentsIndexed(): readonly DocumentDescriptor[] {
    return this.links.all().map((entry) => entry.descriptor)
  }

  /** Parses a document and stores its links. */
  private record(descriptor: DocumentDescriptor, source: string): void {
    const tree = this.parser.parse(source)
    this.links.put({
      descriptor,
      references: this.reader.references(descriptor.id, tree),
      anchors: this.reader.anchors(tree),
    })
  }
}

/** Compares paths whatever separator the platform wrote them with. */
function normalise(path: string): string {
  return path.replace(/\\/g, '/')
}
