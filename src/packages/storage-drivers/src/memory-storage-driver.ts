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

  /** {@inheritDoc @xmled/storage#StorageDriver.measure} */
  public async measure(path: string): Promise<number> {
    return byteLength(await this.read(path))
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.readRange} */
  public async readRange(path: string, start: number, end: number): Promise<string> {
    const held = await this.read(path)
    return held.slice(characterAt(held, start), characterAt(held, end))
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.replaceRange} */
  public async replaceRange(path: string, start: number, end: number, text: string): Promise<void> {
    const held = await this.read(path)
    const head = held.slice(0, characterAt(held, start))
    const tail = held.slice(characterAt(held, end))
    await this.write(path, `${head}${text}${tail}`)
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

/**
 * Length of text once encoded as UTF-8.
 *
 * Computed rather than taken from `Buffer` or `TextEncoder`: this driver runs
 * in a browser as readily as in Node — it backs the stories and the web host —
 * and reaching for a Node built-in there is the failure ADR 014 records. It
 * brought the whole workbench down until it was found.
 *
 * @param text - Text to measure.
 * @returns Its length in bytes.
 */
function byteLength(text: string): number {
  let bytes = 0
  for (const character of text) {
    const point = character.codePointAt(0) ?? 0
    bytes += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4
  }
  return bytes
}

/**
 * Finds the character index a byte offset falls on.
 *
 * Byte offsets are what a range read speaks in; a string is indexed by code
 * unit. Landing inside a character rounds forward to the next one, so a slice
 * never cuts one in half.
 *
 * @param text - Text to walk.
 * @param at - Byte offset to locate.
 * @returns The index to slice at.
 */
function characterAt(text: string, at: number): number {
  const wanted = Math.max(0, at)
  let bytes = 0
  let index = 0
  for (const character of text) {
    if (bytes >= wanted) {
      return index
    }
    bytes += byteLength(character)
    index += character.length
  }
  return text.length
}
