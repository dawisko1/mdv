import { documentIdFromPath, type FileSystemPort, type WorkspaceRootPort } from '@mdv/common'
import type { DocumentRepository, RevealedDocument } from '../contracts'
import {
  contentOffsetOf,
  documentOffsetOf,
  isWindowed,
  MARKDOWN_EXTENSION,
  type DocumentDescriptor,
  type DocumentId,
  type DocumentSlice,
  type DocumentWindow,
  type EditorDocument,
} from '../model'
import type { LargeDocumentService } from '../services/large-document-service'
import type { LineIndexService } from '../services/line-index-service'
import type { DocumentMetricsService } from '../services/document-metrics-service'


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
  return path.trim().length > 0 && MARKDOWN_EXTENSION.test(path)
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
   * The window last handed out for each document, text included.
   *
   * Kept here rather than on the document because it is the *baseline* an edit
   * is measured against: a document being edited no longer holds the text as it
   * was read, which is precisely what makes it an edit. One copy, owned by the
   * only party that can be sure it is the text that was actually read.
   */
  private readonly windows = new Map<DocumentId, DocumentWindow>()

  /**
   * Creates the repository.
   *
   * @param files - Storage boundary used for every access.
   * @param root - Workspace every identifier is relative to.
   * @param large - Decides whether a document is held whole or a window at a
   * time, and does the reading either way.
   * @param lines - Works out which line of the document a window starts on.
   * @param metrics - Holds what a document was measured to contain.
   */
  public constructor(
    private readonly files: FileSystemPort,
    private readonly root: WorkspaceRootPort,
    private readonly large: LargeDocumentService,
    private readonly lines: LineIndexService,
    private readonly metrics: DocumentMetricsService,
  ) {}

  /** {@inheritDoc DocumentRepository.findById} */
  public async findById(id: DocumentId): Promise<EditorDocument | null> {
    const path = this.paths.get(id) ?? `${this.root.current()}/${id}.md`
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
    const descriptor = this.describe(path)
    this.paths.set(descriptor.id, path)
    return { ...descriptor, ...(await this.load(descriptor.id, path, 0)), version: 0, dirty: false }
  }

  /** {@inheritDoc DocumentRepository.openAt} */
  public async openAt(document: EditorDocument, at: number): Promise<RevealedDocument> {
    const held = isWindowed(document) ? this.windows.get(document.id) : undefined
    if (!held) {
      return { document, at }
    }
    // The caller counts characters from the start of what it holds; a window
    // counts bytes from the start of the file. Converting here means no caller
    // has to know the difference exists.
    return this.openAtByte(document, documentOffsetOf(held, at))
  }

  /** {@inheritDoc DocumentRepository.openAtByte} */
  public async openAtByte(document: EditorDocument, at: number): Promise<RevealedDocument> {
    const held = isWindowed(document) ? this.windows.get(document.id) : undefined
    if (!held) {
      return { document, at: 0 }
    }
    const moved = await this.large.windowFor(document.path, held, at)
    if (moved === held) {
      return { document, at: contentOffsetOf(held, at) }
    }
    this.windows.set(document.id, moved)
    return {
      document: {
        ...document,
        content: moved.text,
        window: await this.sliceOf(document.path, moved),
        dirty: false,
      },
      // Where the reader was looking, restated for the text they are now
      // holding: without it, moving the window would drop them at its start.
      at: contentOffsetOf(moved, at),
    }
  }

  /** {@inheritDoc DocumentRepository.save} */
  public async save(document: EditorDocument): Promise<EditorDocument> {
    this.paths.set(document.id, document.path)
    if (isWindowed(document)) {
      return this.saveWindow(document)
    }
    await this.files.write(document.path, document.content)
    return { ...document, dirty: false, version: document.version + 1 }
  }

  /**
   * Reads a document, whole or a window of it, as its size dictates.
   *
   * The choice is made here because this is where bytes become a buffer, and
   * the size of a document is a fact about the document rather than a setting
   * anyone should be asked about (ADR 034).
   */
  private async load(
    id: DocumentId,
    path: string,
    at: number,
  ): Promise<{ readonly content: string; readonly window?: DocumentSlice }> {
    const { strategy } = await this.large.strategyFor(path)
    if (strategy === 'whole') {
      this.windows.delete(id)
      return { content: await this.files.read(path) }
    }
    const window = await this.large.windowAt(path, at)
    this.windows.set(id, window)
    return { content: window.text, window: await this.sliceOf(path, window) }
  }

  /**
   * States where a window sits, without repeating the text it holds.
   *
   * The line number is looked up rather than counted here: it is the count of
   * line breaks before the window, which for a file of two gigabytes is a pass
   * over two gigabytes the first time and a short read every time after
   * (ADR 036).
   *
   * @param path - Document the window came from.
   * @param window - Window to describe.
   * @returns The slice, with the line number when it is known.
   */
  private async sliceOf(path: string, window: DocumentWindow): Promise<DocumentSlice> {
    const firstLine = await this.lines.lineAt(path, window.start, window.totalBytes)
    return {
      start: window.start,
      end: window.end,
      totalBytes: window.totalBytes,
      ...(firstLine === null ? {} : { firstLine }),
    }
  }

  /**
   * Saves a windowed document as the bytes that changed.
   *
   * Writing `content` would write the window over the whole file and lose
   * everything outside it, so a windowed document is never saved that way.
   */
  private async saveWindow(
    document: EditorDocument & { readonly window: DocumentSlice },
  ): Promise<EditorDocument> {
    const held = this.windows.get(document.id)
    if (!held) {
      // Nothing was handed out for this document, so there is no baseline to
      // measure the edit against. Writing `content` would put the window over
      // the whole file, so it is refused rather than guessed at.
      throw new Error(`No window is held for ${document.id}`)
    }
    const delta = this.large.deltaOf(held, document.content)
    if (!delta) {
      return { ...document, dirty: false }
    }
    await this.large.apply(document.path, delta)
    // Every mark past the edit is a byte offset that now points somewhere else,
    // and a line number that is confidently wrong is worse than none. The same
    // goes for a word count: one that survived the edit looks exactly like one
    // that did not (ADR 039).
    this.lines.forget(document.path)
    this.metrics.forget(document.path)
    // The window now describes text that has moved: what follows the edit sits
    // wherever the edit left it, so the window is re-read rather than adjusted.
    const window = await this.large.windowAt(document.path, held.start)
    this.windows.set(document.id, window)
    return {
      ...document,
      content: window.text,
      window: await this.sliceOf(document.path, window),
      dirty: false,
      version: document.version + 1,
    }
  }

  /** {@inheritDoc DocumentRepository.list} */
  public async list(root: string): Promise<readonly DocumentDescriptor[]> {
    const descriptors: DocumentDescriptor[] = []
    await this.walk(root, descriptors)
    return descriptors
  }

  /** Collects every Markdown file below a directory, depth first. */
  private async walk(directory: string, sink: DocumentDescriptor[]): Promise<void> {
    for (const entry of await this.files.list(directory)) {
      if (entry.directory) {
        await this.walk(entry.path, sink)
      } else if (MARKDOWN_EXTENSION.test(entry.name)) {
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
      title: (normalised.split('/').pop() ?? relative).replace(MARKDOWN_EXTENSION, ''),
    }
  }
}
