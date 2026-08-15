// noinspection TypeScriptRedundantGenericType

import { documentIdFromPath, ok, type Result } from '@xmled/common'
import type { DocumentGateway, OpenedDocument } from '@xmled/workspace'
import type { MemoryFileSystem } from './memory-file-system'

/**
 * Document boundary backed by a {@link MemoryFileSystem}.
 *
 * Formatting is the identity, which keeps workspace tests free of any
 * dependency on the editor domain.
 */
export class StubDocumentGateway implements DocumentGateway {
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
}
