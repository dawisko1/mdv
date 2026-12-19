import { documentIdFromPath, type FileSystemPort, type WorkspaceRootPort } from '@mdv/common'
import { inlineLinkBetween, type DocumentId, type DocumentParser } from '@mdv/editor'
import type { LinkRepository, ReferenceReader } from '../contracts'
import type { DocumentReference } from '../model'

/**
 * What renaming a document did to the links pointing at it.
 */
export interface RefactorOutcome {
  /** Documents whose text was rewritten. */
  readonly documents: number
  /** References that were repointed. */
  readonly references: number
  /**
   * Paths of the documents that changed.
   *
   * Returned because their index entries are now stale: they were rewritten on
   * disk without being opened, so whatever is holding the graph has to be told
   * to look at them again. The service does not do that itself — re-indexing is
   * the facade's job, and a service that called it would own half of one.
   */
  readonly paths: readonly string[]
}

/**
 * Keeps references pointing at a document that has moved.
 *
 * A reference is written `[[guide#intro]]` or `[intro](guide.md#intro)`, and
 * both name the document by its path. So moving or renaming
 * a file silently invalidates every link into it: nothing errors, nothing is
 * lost, and the next time anyone looks the graph has a hole where the document
 * used to be.
 *
 * Moving a file is therefore not a storage operation that the graph observes
 * afterwards. It is a *refactor*: the move and the repointing are one change,
 * and the graph reporting broken links afterwards would be the graph reporting
 * that the refactor did not happen (ADR 037).
 *
 * Only the referring documents are rewritten. The moved document's own text is
 * unchanged — it never named itself.
 */
export class ReferenceRefactorService {
  /**
   * Creates the service.
   *
   * @param files - Where the referring documents are read and written.
   * @param root - Workspace every identifier is relative to.
   * @param links - Index answering which documents point at which.
   * @param parser - Reads a referring document to find its links.
   * @param reader - Turns the links of a document into references.
   */
  public constructor(
    private readonly files: FileSystemPort,
    private readonly root: WorkspaceRootPort,
    private readonly links: LinkRepository,
    private readonly parser: DocumentParser,
    private readonly reader: ReferenceReader,
  ) {}

  /**
   * Repoints every reference to a document that has moved.
   *
   * @param previousPath - Where the document was.
   * @param nextPath - Where it now is.
   * @returns How much was rewritten.
   */
  public async rename(previousPath: string, nextPath: string): Promise<RefactorOutcome> {
    const from = this.identify(previousPath)
    const to = this.identify(nextPath)
    if (from === to) {
      // A move within the same folder that keeps the name, or a rename the
      // identifier does not notice. Nothing points anywhere new.
      return { documents: 0, references: 0, paths: [] }
    }
    const paths: string[] = []
    let references = 0
    for (const path of await this.referrersOf(from)) {
      const rewritten = await this.repoint(path, from, to)
      if (rewritten > 0) {
        paths.push(path)
        references += rewritten
      }
    }
    return { documents: paths.length, references, paths }
  }

  /** Paths of the documents holding a reference to an identifier. */
  private async referrersOf(target: DocumentId): Promise<readonly string[]> {
    const holders = this.links
      .all()
      .filter((document) => document.references.some((reference) => reference.to === target))
      .map((document) => document.descriptor.path)
    // Only the ones still there: a document removed in the same breath as the
    // move is not an error, it is just nothing to rewrite.
    const present = await Promise.all(holders.map((path) => this.files.exists(path)))
    return holders.filter((_path, at) => present[at] === true)
  }

  /**
   * Rewrites one document's references to a new identifier.
   *
   * Only the target of each link is replaced, at the range the parser found it:
   * an identifier is a perfectly ordinary word, and rewriting every occurrence
   * of it would edit prose that merely mentions the document. The anchor and
   * the label stay as they were — the anchor is a position inside the document
   * and moves with it.
   */
  private async repoint(path: string, from: DocumentId, to: DocumentId): Promise<number> {
    const source = await this.files.read(path)
    const referrer = this.identify(path)
    const moved = this.reader
      .references(referrer, this.parser.parse(source))
      .filter((reference) => reference.to === from)
      .sort((left, right) => right.targetRange.start - left.targetRange.start)
    let updated = source
    for (const reference of moved) {
      updated =
        updated.slice(0, reference.targetRange.start) +
        targetFor(reference, referrer, to) +
        updated.slice(reference.targetRange.end)
    }
    if (moved.length > 0) {
      await this.files.write(path, updated)
    }
    return moved.length
  }

  /** The identifier a path carries, which is what a reference names. */
  private identify(path: string): DocumentId {
    const normalised = withSlashes(path)
    const root = withSlashes(this.root.current())
    return documentIdFromPath(
      normalised.startsWith(root) ? normalised.slice(root.length + 1) : normalised,
    )
  }
}

/** The Windows path separator, named rather than escaped into a pattern. */
const BACKSLASH = String.fromCharCode(92)

/**
 * Rewrites a path with forward slashes, whichever separator it arrived with.
 *
 * @param path - Path to normalise.
 * @returns The path with forward slashes only.
 */
function withSlashes(path: string): string {
  return path.split(BACKSLASH).join('/')
}

/**
 * Writes the new target of a reference, in the style it was written in.
 *
 * A wiki link names the document by its workspace path; an inline link names
 * it relative to the document it sits in, so it is recomputed from there.
 *
 * @param reference - Reference being repointed.
 * @param referrer - Document the reference is written in.
 * @param to - Document it now points at.
 * @returns The text to write in place of the old target.
 */
function targetFor(reference: DocumentReference, referrer: DocumentId, to: DocumentId): string {
  if (reference.style !== 'wiki') {
    return inlineLinkBetween(referrer, to)
  }
  return /\.(?:md|markdown)$/iu.test(reference.raw) ? `${to}.md` : to
}
