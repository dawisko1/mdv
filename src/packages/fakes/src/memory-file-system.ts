import type { FileEntry, FileSystemPort } from '@xmled/common'

/**
 * File system held in a plain object, keyed by absolute path.
 *
 * Directories are implied by the paths of the files they contain, so a whole
 * workspace is one map literal.
 */
export class MemoryFileSystem implements FileSystemPort {
  private readonly files: Record<string, string>

  /**
   * Creates the file system.
   *
   * @param files - Initial contents, keyed by absolute path.
   */
  public constructor(files: Readonly<Record<string, string>> = {}) {
    this.files = { ...files }
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.read} */
  public async read(path: string): Promise<string> {
    const contents = this.files[path]
    if (contents === undefined) {
      throw new Error(`No such file: ${path}`)
    }
    return contents
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.write} */
  public async write(path: string, contents: string): Promise<void> {
    this.files[path] = contents
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.exists} */
  public async exists(path: string): Promise<boolean> {
    return path in this.files || this.paths().some((file) => file.startsWith(`${path}/`))
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.list} */
  public async list(path: string): Promise<readonly FileEntry[]> {
    const prefix = path.endsWith('/') ? path : `${path}/`
    const names = new Map<string, boolean>()
    for (const file of this.paths()) {
      if (!file.startsWith(prefix)) {
        continue
      }
      const rest = file.slice(prefix.length)
      const slash = rest.indexOf('/')
      names.set(slash === -1 ? rest : rest.slice(0, slash), slash !== -1)
    }
    return [...names.entries()].map(([name, directory]) => ({
      path: `${prefix}${name}`,
      name,
      directory,
    }))
  }

  /**
   * Lists the paths currently stored.
   *
   * @returns Every absolute path held by the file system.
   */
  public paths(): string[] {
    return Object.keys(this.files)
  }
}
