import { documentIdFromPath, type FileSystemPort, type WorkspaceRootPort } from '@xmled/common'
import type { DocumentId } from '@xmled/editor'
import type { LinkRepository } from '../contracts'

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
 * A reference is written `<reference to="guide#intro" />`, and `guide` is the
 * document's identifier — which is derived from its path. So moving or renaming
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
   */
  public constructor(
    private readonly files: FileSystemPort,
    private readonly root: WorkspaceRootPort,
    private readonly links: LinkRepository,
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
   * The replacement is made on the attribute value rather than on the text at
   * large: an identifier is a perfectly ordinary word, and rewriting every
   * occurrence of it would edit prose that merely mentions the document.
   */
  private async repoint(path: string, from: DocumentId, to: DocumentId): Promise<number> {
    const source = await this.files.read(path)
    let rewritten = 0
    const updated = source.replace(TARGET_ATTRIBUTE, (whole, quote: string, value: string) => {
      const [target = '', anchor] = value.split('#')
      if (target !== from) {
        return whole
      }
      rewritten += 1
      // The anchor is a position inside the document and moves with it.
      return `to=${quote}${anchor === undefined ? to : `${to}#${anchor}`}${quote}`
    })
    if (rewritten > 0) {
      await this.files.write(path, updated)
    }
    return rewritten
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
 * A `to` attribute and the quote style it was written with.
 *
 * Matched rather than parsed because the rewrite has to put the document back
 * exactly as it was apart from the one value — reformatting a file as a side
 * effect of renaming another one is not a refactor anybody asked for.
 */
const TARGET_ATTRIBUTE = /to=(["'])([^"']*)\1/gu
