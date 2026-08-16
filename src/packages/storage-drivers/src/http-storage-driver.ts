import {
  joinPath,
  nodeAt,
  normalisePath,
  type NodeKind,
  type StorageCapabilities,
  type StorageDriver,
  type StorageNode,
} from '@xmled/storage/abstractions'

/**
 * The document operations the driver needs from an API client.
 *
 * Declared here rather than imported so the package does not depend on the
 * SDK: the web app passes its client, and a different backend can pass
 * something else that answers the same four questions.
 */
export interface DocumentApi {
  /** Lists every document of the signed-in account. */
  documents(): Promise<readonly { readonly id: string; readonly path: string }[]>
  /** Reads one document. */
  document(id: string): Promise<{ readonly content: string }>
  /** Creates or replaces one document. */
  saveDocument(
    id: string,
    input: { readonly path: string; readonly title: string; readonly content: string },
  ): Promise<unknown>
  /** Removes one document. */
  deleteDocument?(id: string): Promise<unknown>
}

/**
 * Settings of an API-backed storage.
 */
export interface HttpStorageDriverOptions {
  /** Virtual root every path hangs below. */
  readonly root?: string
}

/**
 * Storage served by the API.
 *
 * A browser has no disk: paths name documents of the signed-in account, and
 * folders exist only as the shape of those paths. That is why this driver
 * reports no `create` for folders and no `browse` — an honest capability set
 * is what lets the workbench hide what it cannot offer instead of failing.
 */
export class HttpStorageDriver implements StorageDriver {
  /** {@inheritDoc @xmled/storage#StorageDriver.name} */
  public readonly name = 'http'

  /** {@inheritDoc @xmled/storage#StorageDriver.capabilities} */
  public readonly capabilities: StorageCapabilities

  private readonly root: string

  private cache: readonly { readonly id: string; readonly path: string }[] = []

  /**
   * Creates the driver.
   *
   * @param api - Document operations of the backend.
   * @param options - Virtual root.
   */
  public constructor(
    private readonly api: DocumentApi,
    options: HttpStorageDriverOptions = {},
  ) {
    this.root = normalisePath(options.root ?? '/workspace')
    this.capabilities = {
      write: true,
      create: true,
      remove: api.deleteDocument !== undefined,
      move: true,
      browse: false,
    }
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.list} */
  public async list(path: string): Promise<readonly StorageNode[]> {
    this.cache = await this.api.documents()
    const prefix = `${normalisePath(path)}/`
    const children = new Map<string, NodeKind>()
    for (const document of this.cache) {
      const full = joinPath(this.root, document.path)
      if (!full.startsWith(prefix)) {
        continue
      }
      const rest = full.slice(prefix.length)
      const slash = rest.indexOf('/')
      children.set(slash === -1 ? rest : rest.slice(0, slash), slash === -1 ? 'file' : 'folder')
    }
    return [...children.entries()].map(([name, kind]) => nodeAt(joinPath(path, name), kind))
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.read} */
  public async read(path: string): Promise<string> {
    const document = await this.api.document(this.identifierOf(path))
    return document.content
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.write} */
  public async write(path: string, contents: string): Promise<void> {
    const id = this.identifierOf(path)
    await this.api.saveDocument(id, { path, title: id, content: contents })
  }

  /**
   * Accepts a folder without creating anything.
   *
   * A folder here is the shape of a document's path, so it comes into
   * existence with the first document put inside it and cannot be created on
   * its own.
   *
   * @returns A promise resolved immediately.
   */
  public createFolder(): Promise<void> {
    return Promise.resolve()
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.remove} */
  public async remove(path: string): Promise<void> {
    await this.api.deleteDocument?.(this.identifierOf(path))
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.move} */
  public async move(from: string, to: string): Promise<void> {
    const contents = await this.read(from)
    await this.write(to, contents)
    await this.remove(from)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.exists} */
  public async exists(path: string): Promise<boolean> {
    if (this.cache.length === 0) {
      this.cache = await this.api.documents()
    }
    const id = this.identifierOf(path)
    return this.cache.some(
      (document) => document.id === id || joinPath(this.root, document.path).startsWith(`${path}/`),
    )
  }

  /** Maps a virtual path onto a document identifier. */
  private identifierOf(path: string): string {
    return normalisePath(path)
      .replace(`${this.root}/`, '')
      .replace(/\.xml$/i, '')
  }
}
