import {
  mkdir,
  open,
  readdir,
  readFile,
  rename,
  rm,
  stat,
  unlink,
  writeFile,
} from 'node:fs/promises'
import { dirname, isAbsolute, join, relative, resolve } from 'node:path'
import {
  fullCapabilities,
  nodeAt,
  normalisePath,
  type NodeKind,
  type StorageCapabilities,
  type StorageDriver,
  type StorageNode,
} from '@mdv/storage/abstractions'
import { decodeText, encodeText } from './text-encoding'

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
  /** {@inheritDoc @mdv/storage#StorageDriver.name} */
  public readonly name = 'node'

  /** {@inheritDoc @mdv/storage#StorageDriver.capabilities} */
  public readonly capabilities: StorageCapabilities

  /**
   * Creates the driver.
   *
   * @param options - Confinement root and folder picker.
   */
  public constructor(private readonly options: NodeStorageDriverOptions = {}) {
    this.capabilities = { ...fullCapabilities, browse: options.browse !== undefined }
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.list} */
  public async list(path: string): Promise<readonly StorageNode[]> {
    const directory = this.guard(path)
    const entries = await readdir(directory, { withFileTypes: true })
    return entries.map((entry) =>
      nodeAt(normalisePath(join(directory, entry.name)), entry.isDirectory() ? 'folder' : 'file'),
    )
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.read} */
  public async read(path: string): Promise<string> {
    const target = this.guard(path)
    // Reading a directory fails as `EISDIR` from inside the platform, several
    // frames below anything that knows what was being attempted. Saying so
    // here costs one stat and produces an error a caller can act on.
    if ((await stat(target)).isDirectory()) {
      throw new Error(`Not a file: ${path}`)
    }
    return decodeText(await readFile(target))
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.write} */
  public async write(path: string, contents: string): Promise<void> {
    const target = this.guard(path)
    // A new document in a new folder is one gesture for the user; it should
    // not be two calls for the caller.
    await mkdir(dirname(target), { recursive: true })
    // In the encoding the file already has: an editor that reads a UTF-16 note
    // and writes it back as something else has changed a file nobody edited.
    await writeFile(target, encodeText(contents, await existing(target)))
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.createFolder} */
  public async createFolder(path: string): Promise<void> {
    await mkdir(this.guard(path), { recursive: true })
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.remove} */
  public async remove(path: string, kind: NodeKind, recursive: boolean): Promise<void> {
    const target = this.guard(path)
    if (kind === 'file') {
      await unlink(target)
      return
    }
    await rm(target, { recursive, force: false })
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.move} */
  public async move(from: string, to: string): Promise<void> {
    const target = this.guard(to)
    await mkdir(dirname(target), { recursive: true })
    await rename(this.guard(from), target)
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.exists} */
  public async exists(path: string): Promise<boolean> {
    try {
      await stat(this.guard(path))
      return true
    } catch {
      return false
    }
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.browse} */
  public browse(): Promise<string | null> {
    return this.options.browse?.() ?? Promise.resolve(null)
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.measure} */
  public async measure(path: string): Promise<number> {
    return (await stat(this.guard(path))).size
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.readRange} */
  public async readRange(path: string, start: number, end: number): Promise<string> {
    const handle = await open(this.guard(path), 'r')
    try {
      const length = Math.max(0, end - start)
      const buffer = Buffer.alloc(length)
      const { bytesRead } = await handle.read(buffer, 0, length, Math.max(0, start))
      return decodeWhole(buffer.subarray(0, bytesRead), start > 0)
    } finally {
      await handle.close()
    }
  }

  /** {@inheritDoc @mdv/storage#StorageDriver.replaceRange} */
  public async replaceRange(path: string, start: number, end: number, text: string): Promise<void> {
    const target = this.guard(path)
    const replacement = Buffer.from(text, 'utf8')
    const tail = end - start === replacement.length ? null : await readTail(target, end)
    const handle = await open(target, 'r+')
    try {
      await handle.write(replacement, 0, replacement.length, start)
      if (tail) {
        // Only the bytes after the edit are rewritten, and only when the edit
        // changed the length. Rewriting the file whole would cost its whole
        // size for a one-character change, which is the thing a large document
        // cannot afford (ADR 034).
        await handle.write(tail, 0, tail.length, start + replacement.length)
        await handle.truncate(start + replacement.length + tail.length)
      }
    } finally {
      await handle.close()
    }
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

/**
 * Reads everything after an offset, for a replacement that shifts it.
 *
 * @param path - File to read.
 * @param from - Offset the tail begins at.
 * @returns The bytes after the offset.
 */
async function readTail(path: string, from: number): Promise<Buffer> {
  const handle = await open(path, 'r')
  try {
    const size = (await handle.stat()).size
    const length = Math.max(0, size - from)
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, from)
    return buffer
  } finally {
    await handle.close()
  }
}

/**
 * Decodes bytes that may begin or end mid-character.
 *
 * A byte offset in a UTF-8 file lands wherever it lands, and decoding half of a
 * multi-byte character yields a replacement character — a silent corruption in
 * whatever the editor then shows. The partial sequences at the edges are
 * dropped instead, so the text returned is always something that was really
 * there, and callers align to line boundaries when they need exactness.
 *
 * @param bytes - Raw bytes read.
 * @param trimHead - True when the range may have started mid-character.
 * @returns The text those bytes definitely spell.
 */
function decodeWhole(bytes: Buffer, trimHead: boolean): string {
  let start = 0
  // A continuation byte is 10xxxxxx; skipping them reaches the real character.
  while (
    trimHead &&
    start < bytes.length &&
    (bytes[start] ?? 0) >= 0x80 &&
    (bytes[start] ?? 0) < 0xc0
  ) {
    start += 1
  }
  let end = bytes.length
  while (end > start && incomplete(bytes, end)) {
    end -= 1
  }
  return bytes.subarray(start, end).toString('utf8')
}

/** Whether the sequence ending at an offset is a character cut in half. */
function incomplete(bytes: Buffer, end: number): boolean {
  const lead = bytes[end - 1] ?? 0
  if (lead < 0x80) {
    return false
  }
  const width = lead >= 0xf0 ? 4 : lead >= 0xe0 ? 3 : lead >= 0xc0 ? 2 : 0
  if (width > 0) {
    return true
  }
  // A continuation byte: walk back to its lead and see whether it is all here.
  let at = end - 1
  while (at > 0 && (bytes[at] ?? 0) >= 0x80 && (bytes[at] ?? 0) < 0xc0) {
    at -= 1
  }
  const start = bytes[at] ?? 0
  const expected = start >= 0xf0 ? 4 : start >= 0xe0 ? 3 : start >= 0xc0 ? 2 : 1
  return end - at < expected
}

/** What a file holds now, or undefined when there is none yet. */
async function existing(path: string): Promise<Buffer | undefined> {
  try {
    const bytes = await readFile(path)
    return bytes.length > 0 ? bytes : undefined
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return undefined
    }
    throw error
  }
}
