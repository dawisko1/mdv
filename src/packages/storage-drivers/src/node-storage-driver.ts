import { mkdir, readdir, readFile, rename, rm, stat, unlink, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import {
  fullCapabilities,
  nodeAt,
  normalisePath,
  type NodeKind,
  type StorageCapabilities,
  type StorageDriver,
  type StorageNode,
} from '@xmled/storage/abstractions'

/**
 * Settings of a disk-backed storage.
 */
export interface NodeStorageDriverOptions {
  /**
   * Absolute path every access must stay inside. Without one, the driver will
   * reach anywhere the process can — appropriate for a main process that has
   * just shown the user a folder picker, and never for one taking paths from
   * a renderer.
   *
   * A function is read on every access, which is what a host needs once the
   * user can open a different folder: the confinement has to follow them.
   */
  readonly root?: string | (() => string)
  /**
   * Asks the user to choose a folder. Supplied by the host, because the dialog
   * belongs to the shell rather than to the file system.
   */
  readonly browse?: () => Promise<string | null>
}

/**
 * Storage backed by the local disk.
 *
 * This is the driver that used to live inside the desktop app. It is a
 * package now because the desktop is not the only host that will ever have a
 * disk — a CLI and a server have one too — and because a driver in an app is a
 * driver nobody else can reuse (ADR 024).
 */
export class NodeStorageDriver implements StorageDriver {
  /** {@inheritDoc @xmled/storage#StorageDriver.name} */
  public readonly name = 'node'

  /** {@inheritDoc @xmled/storage#StorageDriver.capabilities} */
  public readonly capabilities: StorageCapabilities

  /**
   * Creates the driver.
   *
   * @param options - Confinement root and folder picker.
   */
  public constructor(private readonly options: NodeStorageDriverOptions = {}) {
    this.capabilities = { ...fullCapabilities, browse: options.browse !== undefined }
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.list} */
  public async list(path: string): Promise<readonly StorageNode[]> {
    const directory = this.guard(path)
    const entries = await readdir(directory, { withFileTypes: true })
    return entries.map((entry) =>
      nodeAt(normalisePath(join(directory, entry.name)), entry.isDirectory() ? 'folder' : 'file'),
    )
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.read} */
  public async read(path: string): Promise<string> {
    const target = this.guard(path)
    // Reading a directory fails as `EISDIR` from inside the platform, several
    // frames below anything that knows what was being attempted. Saying so
    // here costs one stat and produces an error a caller can act on.
    if ((await stat(target)).isDirectory()) {
      throw new Error(`Not a file: ${path}`)
    }
    return readFile(target, 'utf8')
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.write} */
  public async write(path: string, contents: string): Promise<void> {
    const target = this.guard(path)
    // A new document in a new folder is one gesture for the user; it should
    // not be two calls for the caller.
    await mkdir(dirname(target), { recursive: true })
    await writeFile(target, contents, 'utf8')
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.createFolder} */
  public async createFolder(path: string): Promise<void> {
    await mkdir(this.guard(path), { recursive: true })
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.remove} */
  public async remove(path: string, kind: NodeKind, recursive: boolean): Promise<void> {
    const target = this.guard(path)
    if (kind === 'file') {
      await unlink(target)
      return
    }
    await rm(target, { recursive, force: false })
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.move} */
  public async move(from: string, to: string): Promise<void> {
    const target = this.guard(to)
    await mkdir(dirname(target), { recursive: true })
    await rename(this.guard(from), target)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.exists} */
  public async exists(path: string): Promise<boolean> {
    try {
      await stat(this.guard(path))
      return true
    } catch {
      return false
    }
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.browse} */
  public browse(): Promise<string | null> {
    return this.options.browse?.() ?? Promise.resolve(null)
  }

  /** Rejects any path that would escape the confinement root. */
  private guard(path: string): string {
    if (path.trim().length === 0) {
      // An empty path resolves to the confinement root, which exists — so it
      // passes every check and then fails at the operation. Refusing it here
      // turns a puzzling error into an obvious one.
      throw new Error('A path is required.')
    }
    const root = this.confinement()
    const target = isAbsolute(path) ? resolve(path) : resolve(root ?? '.', path)
    if (!root) {
      return target
    }
    const inside = relative(root, target)
    if (inside.startsWith('..')) {
      throw new Error(`Path outside of the workspace: ${path}`)
    }
    return target
  }

  /** Reads the confinement root as it stands now. */
  private confinement(): string | null {
    const root = typeof this.options.root === 'function' ? this.options.root() : this.options.root
    return root ? resolve(root) : null
  }
}
