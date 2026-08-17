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
  public read(resource: IndexedResource): Promise<string> {
    return this.files.read(resource.locator)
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
