import { documentIdFromPath, type FileSystemPort, type WorkspaceRootPort } from '@xmled/common'
import type { DocumentRepository } from '../contracts'
import type { DocumentDescriptor, DocumentId, EditorDocument } from '../model'

const XML_EXTENSION = /\.xml$/i

/**
 * Tests whether a path could name a document at all.
 *
 * The same rule the workspace walk applies, used before a read rather than
 * after one. An empty path is refused explicitly: it resolves to the workspace
 * root on every platform, which exists, and reading a directory is an error
 * the caller cannot do anything with.
 *
 * @param path - Path to judge.
 * @returns True when the path names something readable as a document.
 */
function isDocumentPath(path: string): boolean {
  return path.trim().length > 0 && XML_EXTENSION.test(path)
}

/**
 * Document persistence backed by the file system boundary.
 *
 * The repository owns the mapping between paths and document identifiers, so
 * services never build a path themselves.
 */
export class FileDocumentRepository implements DocumentRepository {
  private readonly paths = new Map<DocumentId, string>()

  /**
   * Creates the repository.
   *
   * @param files - Storage boundary used for every access.
   * @param root - Workspace every identifier is relative to.
   */
  public constructor(
    private readonly files: FileSystemPort,
    private readonly root: WorkspaceRootPort,
  ) {}

  /** {@inheritDoc DocumentRepository.findById} */
  public async findById(id: DocumentId): Promise<EditorDocument | null> {
    const path = this.paths.get(id) ?? `${this.root.current()}/${id}.xml`
    return this.findByPath(path)
  }

  /** {@inheritDoc DocumentRepository.findByPath} */
  public async findByPath(path: string): Promise<EditorDocument | null> {
    // `exists` answers "is there something here", and a folder is something.
    // Only a path that names a document is worth reading: reading a directory
    // fails deep inside the platform, with an error nothing above can act on.
    if (!isDocumentPath(path) || !(await this.files.exists(path))) {
      return null
    }
    const content = await this.files.read(path)
    const descriptor = this.describe(path)
    this.paths.set(descriptor.id, path)
    return { ...descriptor, content, version: 0, dirty: false }
  }

  /** {@inheritDoc DocumentRepository.save} */
  public async save(document: EditorDocument): Promise<EditorDocument> {
    await this.files.write(document.path, document.content)
    this.paths.set(document.id, document.path)
    return { ...document, dirty: false, version: document.version + 1 }
  }

  /** {@inheritDoc DocumentRepository.list} */
  public async list(root: string): Promise<readonly DocumentDescriptor[]> {
    const descriptors: DocumentDescriptor[] = []
    await this.walk(root, descriptors)
    return descriptors
  }

  /** Collects every XML file below a directory, depth first. */
  private async walk(directory: string, sink: DocumentDescriptor[]): Promise<void> {
    for (const entry of await this.files.list(directory)) {
      if (entry.directory) {
        await this.walk(entry.path, sink)
      } else if (XML_EXTENSION.test(entry.name)) {
        const descriptor = this.describe(entry.path)
        this.paths.set(descriptor.id, entry.path)
        sink.push(descriptor)
      }
    }
  }

  /** Derives the identifier and title of a document from its path. */
  private describe(path: string): DocumentDescriptor {
    const normalised = path.replace(/\\/g, '/')
    const root = this.root.current()
    const relative = normalised.startsWith(root.replace(/\\/g, '/'))
      ? normalised.slice(root.length + 1)
      : normalised
    return {
      id: documentIdFromPath(relative),
      path,
      title: (normalised.split('/').pop() ?? relative).replace(XML_EXTENSION, ''),
    }
  }
}
