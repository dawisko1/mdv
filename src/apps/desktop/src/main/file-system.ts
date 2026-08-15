import { readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { isAbsolute, join, relative, resolve } from 'node:path'
import type { FileEntry, FileSystemPort } from '@xmled/common'

/**
 * File access of the main process, confined to the workspace root.
 *
 * The renderer can only name paths; deciding whether a path may be touched is
 * the responsibility of this class, which is the one place that knows the
 * real file system.
 */
export class WorkspaceFileSystem implements FileSystemPort {
  private readonly root: string

  /**
   * Creates the file system.
   *
   * @param root - Absolute path every access must stay inside.
   */
  public constructor(root: string) {
    this.root = resolve(root)
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.read} */
  public async read(path: string): Promise<string> {
    return readFile(this.guard(path), 'utf8')
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.write} */
  public async write(path: string, contents: string): Promise<void> {
    await writeFile(this.guard(path), contents, 'utf8')
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.list} */
  public async list(path: string): Promise<readonly FileEntry[]> {
    const directory = this.guard(path)
    const entries = await readdir(directory, { withFileTypes: true })
    return entries.map((entry) => ({
      path: join(directory, entry.name),
      name: entry.name,
      directory: entry.isDirectory(),
    }))
  }

  /** {@inheritDoc @xmled/common#FileSystemPort.exists} */
  public async exists(path: string): Promise<boolean> {
    try {
      await stat(this.guard(path))
      return true
    } catch {
      return false
    }
  }

  /** Rejects any path that would escape the workspace root. */
  private guard(path: string): string {
    const target = isAbsolute(path) ? resolve(path) : resolve(this.root, path)
    const inside = relative(this.root, target)
    if (inside.startsWith('..')) {
      throw new Error(`Path outside of the workspace: ${path}`)
    }
    return target
  }
}
