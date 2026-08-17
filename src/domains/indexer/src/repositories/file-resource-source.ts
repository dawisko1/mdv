import { asRootPort, type FileSystemPort, type WorkspaceRootPort } from '@xmled/common'
import type { ResourceSource } from '../contracts'
import type { IndexedResource } from '../model'

/**
 * Settings of a file-backed corpus.
 */
export interface FileResourceSourceOptions {
  /**
   * Workspace the scan starts from.
   *
   * A port rather than a path so a scan after a second folder is opened reads
   * that folder rather than the one the container was built with.
   */
  readonly root: string | WorkspaceRootPort
  /** Extensions taken into the corpus, lower-cased and dotted. */
  readonly extensions: readonly string[]
  /** Directory names never descended into. */
  readonly ignore?: readonly string[]
}

const DEFAULT_IGNORE = ['node_modules', '.git', 'dist', 'out']

/**
 * Most bytes taken from any one resource when reading it whole.
 *
 * A corpus is read to learn vocabulary and to answer searches, and neither
 * needs a gigabyte in memory at once. Beyond this the head is taken and the
 * rest reached by range, so one enormous document cannot cost the scan the
 * whole workspace (ADR 034).
 */
const MAX_WHOLE_READ_BYTES = 4 * 1024 * 1024

/**
 * A corpus made of the files below a root directory.
 *
 * The domain stays storage-agnostic; this is where "a resource" becomes "a
 * file", using the same file system boundary every other repository goes
 * through, so the web and desktop hosts index their own worlds unchanged.
 */
export class FileResourceSource implements ResourceSource {
  private readonly ignored: ReadonlySet<string>

  private readonly root: WorkspaceRootPort

  /**
   * Creates the source.
   *
   * @param files - Storage boundary used for every access.
   * @param options - Root, extensions, and directories to skip.
   */
  public constructor(
    private readonly files: FileSystemPort,
    private readonly options: FileResourceSourceOptions,
  ) {
    this.ignored = new Set(options.ignore ?? DEFAULT_IGNORE)
    this.root = asRootPort(options.root)
  }

  /** {@inheritDoc ResourceSource.list} */
  public async list(): Promise<readonly IndexedResource[]> {
    const found: IndexedResource[] = []
    await this.walk(this.root.current(), found)
    return found
  }

  /** {@inheritDoc ResourceSource.read} */
  public async read(resource: IndexedResource): Promise<string> {
    const bytes = await this.measure(resource)
    if (bytes <= MAX_WHOLE_READ_BYTES || !this.files.readRange) {
      return this.files.read(resource.locator)
    }
    // The head rather than the whole: what the index learns from a document is
    // its vocabulary, and a document states its vocabulary early. Anything
    // needing all of it asks by range.
    return this.readRange(resource, 0, MAX_WHOLE_READ_BYTES)
  }

  /** {@inheritDoc ResourceSource.measure} */
  public async measure(resource: IndexedResource): Promise<number> {
    return (await this.files.measure?.(resource.locator)) ?? 0
  }

  /** {@inheritDoc ResourceSource.readRange} */
  public async readRange(resource: IndexedResource, start: number, end: number): Promise<string> {
    return (await this.files.readRange?.(resource.locator, start, end)) ?? ''
  }

  /** {@inheritDoc ResourceSource.describe} */
  public describe(locator: string): IndexedResource {
    const normalised = locator.replace(/\\/g, '/')
    const root = this.root.current().replace(/\\/g, '/')
    const relative = normalised.startsWith(root) ? normalised.slice(root.length + 1) : normalised
    return {
      id: relative,
      locator,
      label: normalised.split('/').pop() ?? relative,
    }
  }

  /** Collects every accepted file below a directory, depth first. */
  private async walk(directory: string, sink: IndexedResource[]): Promise<void> {
    for (const entry of await this.files.list(directory)) {
      if (entry.directory) {
        if (!this.ignored.has(entry.name)) {
          await this.walk(entry.path, sink)
        }
      } else if (this.accepts(entry.name)) {
        sink.push(this.describe(entry.path))
      }
    }
  }

  /** True when a file name carries one of the configured extensions. */
  private accepts(name: string): boolean {
    const lower = name.toLowerCase()
    return this.options.extensions.some((extension) => lower.endsWith(extension))
  }
}
