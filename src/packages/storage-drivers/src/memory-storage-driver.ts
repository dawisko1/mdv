import {
  fullCapabilities,
  joinPath,
  nodeAt,
  normalisePath,
  type NodeKind,
  type StorageCapabilities,
  type StorageDriver,
  type StorageNode,
} from '@xmled/storage/abstractions'

/**
 * A storage held in a plain object, keyed by path.
 *
 * Folders are implied by the paths of the files inside them, so a whole
 * workspace is one map literal — plus an explicit set for the folders that
 * have been created but are still empty, which a purely implied model cannot
 * represent and which the create-a-folder feature obviously needs.
 */
export class MemoryStorageDriver implements StorageDriver {
  /** {@inheritDoc @xmled/storage#StorageDriver.name} */
  public readonly name = 'memory'

  /** {@inheritDoc @xmled/storage#StorageDriver.capabilities} */
  public readonly capabilities: StorageCapabilities = { ...fullCapabilities, browse: false }

  private readonly files = new Map<string, string>()

  private readonly folders = new Set<string>()

  /**
   * Creates the driver.
   *
   * @param files - Initial contents, keyed by path.
   */
  public constructor(files: Readonly<Record<string, string>> = {}) {
    for (const [path, contents] of Object.entries(files)) {
      this.files.set(normalisePath(path), contents)
    }
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.list} */
  public list(path: string): Promise<readonly StorageNode[]> {
    const prefix = `${normalisePath(path)}/`
    const children = new Map<string, NodeKind>()
    for (const held of [...this.files.keys(), ...this.folders]) {
      if (!held.startsWith(prefix)) {
        continue
      }
      const rest = held.slice(prefix.length)
      const slash = rest.indexOf('/')
      const name = slash === -1 ? rest : rest.slice(0, slash)
      const kind: NodeKind = slash === -1 && this.files.has(held) ? 'file' : 'folder'
      // A path seen as a folder stays a folder: one child settles it.
      if (kind === 'folder' || !children.has(name)) {
        children.set(name, kind)
      }
    }
    return Promise.resolve(
      [...children.entries()].map(([name, kind]) => nodeAt(joinPath(path, name), kind)),
    )
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.read} */
  public read(path: string): Promise<string> {
    const contents = this.files.get(normalisePath(path))
    return contents === undefined
      ? Promise.reject(new Error(`No such file: ${path}`))
      : Promise.resolve(contents)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.write} */
  public write(path: string, contents: string): Promise<void> {
    this.files.set(normalisePath(path), contents)
    return Promise.resolve()
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.createFolder} */
  public createFolder(path: string): Promise<void> {
    this.folders.add(normalisePath(path))
    return Promise.resolve()
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.remove} */
  public remove(path: string, _kind: NodeKind, recursive: boolean): Promise<void> {
    const target = normalisePath(path)
    this.files.delete(target)
    this.folders.delete(target)
    if (recursive) {
      for (const held of [...this.files.keys()]) {
        if (held.startsWith(`${target}/`)) {
          this.files.delete(held)
        }
      }
      for (const held of [...this.folders]) {
        if (held.startsWith(`${target}/`)) {
          this.folders.delete(held)
        }
      }
    }
    return Promise.resolve()
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.move} */
  public move(from: string, to: string): Promise<void> {
    const source = normalisePath(from)
    const target = normalisePath(to)
    for (const [held, contents] of [...this.files.entries()]) {
      if (held === source || held.startsWith(`${source}/`)) {
        this.files.delete(held)
        this.files.set(target + held.slice(source.length), contents)
      }
    }
    for (const held of [...this.folders]) {
      if (held === source || held.startsWith(`${source}/`)) {
        this.folders.delete(held)
        this.folders.add(target + held.slice(source.length))
      }
    }
    return Promise.resolve()
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.exists} */
  public exists(path: string): Promise<boolean> {
    const target = normalisePath(path)
    return Promise.resolve(
      this.files.has(target) ||
        this.folders.has(target) ||
        [...this.files.keys(), ...this.folders].some((held) => held.startsWith(`${target}/`)),
    )
  }

  /**
   * Lists every file the driver holds.
   *
   * @returns The paths, in insertion order.
   */
  public paths(): string[] {
    return [...this.files.keys()]
  }
}
