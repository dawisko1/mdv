import { documentIdFromPath, ok, type Result } from '@xmled/common'
import type {
  CorrectionOutcome,
  DocumentGateway,
  OpenedDocument,
  RevealedDocument,
} from '@xmled/workspace/abstractions'
import type { MemoryFileSystem } from './memory-file-system'

/**
 * Document boundary backed by a {@link MemoryFileSystem}.
 *
 * Formatting is a trim rather than a real reformat, which keeps a consumer of
 * this fake free of any dependency on the editing domain. Anything that needs
 * genuine formatting should bind the real gateway instead.
 */
export class MemoryDocumentGateway implements DocumentGateway {
  /** Paths saved through the gateway, in call order. */
  public readonly saved: string[] = []

  /**
   * Creates the gateway.
   *
   * @param files - File system holding the documents.
   * @param root - Workspace root identifiers are derived from.
   */
  public constructor(
    private readonly files: MemoryFileSystem,
    private readonly root = '/w',
  ) {}

  /**
   * Hands the document straight back.
   *
   * The fake holds every document whole, so there is never a window to move.
   *
   * @param document - Document being read.
   * @returns The same document.
   */
  public async reveal(document: OpenedDocument, at: number): Promise<RevealedDocument> {
    return { document, at }
  }

  /**
   * Hands the document straight back.
   *
   * @param document - Document being read.
   * @returns The same document, positioned at its start.
   */
  public async revealByte(document: OpenedDocument): Promise<RevealedDocument> {
    return { document, at: 0 }
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.open} */
  public async open(path: string): Promise<OpenedDocument | null> {
    if (!(await this.files.exists(path))) {
      return null
    }
    const relative = path.startsWith(`${this.root}/`) ? path.slice(this.root.length + 1) : path
    return {
      id: documentIdFromPath(relative),
      path,
      title: (path.split('/').pop() ?? path).replace(/\.xml$/i, ''),
      content: await this.files.read(path),
    }
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.save} */
  public async save(document: OpenedDocument): Promise<void> {
    await this.files.write(document.path, document.content)
    this.saved.push(document.path)
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.format} */
  public format(source: string): Result<string, Error> {
    return ok(source.trim())
  }

  /**
   * Reports that nothing could be corrected.
   *
   * The fake has no language check to correct anything with, so it says so
   * rather than pretending. Anything testing real corrections binds the real
   * gateway.
   *
   * @param _documentId - Document the text belongs to, unused here.
   * @param source - Text handed back untouched.
   * @returns An outcome with no corrections applied.
   */
  // A fake holds every document whole, so correcting the file and correcting
  // the held text are the same act.
  /** {@inheritDoc @xmled/workspace#DocumentGateway.fixAllInFile} */
  public async fixAllInFile(document: OpenedDocument): Promise<CorrectionOutcome> {
    return this.fixAll(document.id, document.content)
  }

  /** {@inheritDoc @xmled/workspace#DocumentGateway.fixAll} */
  public fixAll(_documentId: string, source: string): CorrectionOutcome {
    return { content: source, applied: 0, unfixable: 0 }
  }
}
