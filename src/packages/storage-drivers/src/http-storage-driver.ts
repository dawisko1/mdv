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
 * Name of the document that marks an otherwise empty folder.
 *
 * A folder here is the shape of a document's path, so an empty one has nothing
 * to give it existence. Storing a marker beside it is what lets a folder be
 * created before anything is put inside — the same trick object stores use for
 * the same reason.
 */
const FOLDER_MARKER = '.keep'

/**
 * Character a path separator becomes inside a document identifier.
 *
 * Identifiers travel as a single URL path segment and must not contain a
 * separator, so nested documents need one that survives the round trip.
 */
const SEPARATOR_ESCAPE = '~'

/**
 * Storage served by the API.
 *
 * A browser has no disk: paths name documents of the signed-in account, and
 * folders exist only as the shape of those paths.
 */
export class HttpStorageDriver implements StorageDriver {
  /** {@inheritDoc @xmled/storage#StorageDriver.name} */
  public readonly name = 'http'

  /** {@inheritDoc @xmled/storage#StorageDriver.capabilities} */
  public readonly capabilities: StorageCapabilities

  private readonly root: string

  private cache: readonly { readonly id: string; readonly path: string }[] | null = null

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
      // A document API serves whole documents; there is no range to ask for.
      ranges: false,
    }
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.list} */
  public async list(path: string): Promise<readonly StorageNode[]> {
    const prefix = `${normalisePath(path)}/`
    const children = new Map<string, NodeKind>()
    for (const document of await this.documents()) {
      const full = this.pathOf(document.path)
      if (!full.startsWith(prefix)) {
        continue
      }
      const rest = full.slice(prefix.length)
      const slash = rest.indexOf('/')
      const name = slash === -1 ? rest : rest.slice(0, slash)
      // The marker gives its folder existence; it is not itself a child.
      if (slash === -1 && name === FOLDER_MARKER) {
        continue
      }
      children.set(name, slash === -1 ? 'file' : 'folder')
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
    await this.store(path, contents)
  }

  /**
   * Creates a folder by storing the marker that gives it existence.
   *
   * @param path - Absolute path of the folder.
   */
  public async createFolder(path: string): Promise<void> {
    await this.store(joinPath(path, FOLDER_MARKER), '')
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.remove} */
  public async remove(path: string): Promise<void> {
    for (const document of await this.beneath(path)) {
      await this.api.deleteDocument?.(document.id)
    }
    this.cache = null
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.move} */
  public async move(from: string, to: string): Promise<void> {
    const moving = await this.beneath(from)
    for (const document of moving) {
      const destination = this.pathOf(document.path).replace(normalisePath(from), normalisePath(to))
      await this.store(destination, (await this.api.document(document.id)).content)
      await this.api.deleteDocument?.(document.id)
    }
    this.cache = null
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.exists} */
  public async exists(path: string): Promise<boolean> {
    const target = normalisePath(path)
    return (await this.documents()).some((document) => {
      const full = this.pathOf(document.path)
      return full === target || full.startsWith(`${target}/`)
    })
  }

  /**
   * Writes one document and drops the listing that no longer describes it.
   *
   * @param path - Absolute path of the document.
   * @param contents - Text to store.
   */
  private async store(path: string, contents: string): Promise<void> {
    const id = this.identifierOf(path)
    await this.api.saveDocument(id, { path: this.relativeOf(path), title: id, content: contents })
    this.cache = null
  }

  /**
   * Lists the stored documents, fetching them when the cache is cold.
   *
   * @returns Every document of the account.
   */
  private async documents(): Promise<readonly { readonly id: string; readonly path: string }[]> {
    if (!this.cache) {
      this.cache = await this.api.documents()
    }
    return this.cache
  }

  /**
   * Collects the documents at or below a path.
   *
   * @param path - Absolute path of a document or a folder.
   * @returns The documents the operation covers.
   */
  private async beneath(
    path: string,
  ): Promise<readonly { readonly id: string; readonly path: string }[]> {
    const target = normalisePath(path)
    return (await this.documents()).filter((document) => {
      const full = this.pathOf(document.path)
      return full === target || full.startsWith(`${target}/`)
    })
  }

  /**
   * Expands a stored path into the absolute path the workbench uses.
   *
   * Stored paths are relative to the workspace root. Joining an absolute one
   * onto the root doubled it, which put every document written by this driver
   * outside the prefix its own listing searched — created files simply never
   * appeared, and nothing failed on the way.
   *
   * @param stored - Path as the backend returned it.
   * @returns The absolute path inside this driver's root.
   */
  private pathOf(stored: string): string {
    const normalised = normalisePath(stored)
    return normalised.startsWith(`${this.root}/`) ? normalised : joinPath(this.root, stored)
  }

  /** Maps an absolute path onto the workspace-relative path the backend stores. */
  private relativeOf(path: string): string {
    return normalisePath(path).replace(`${this.root}/`, '')
  }

  /** Maps an absolute path onto a document identifier. */
  private identifierOf(path: string): string {
    return this.relativeOf(path)
      .replace(/\.xml$/i, '')
      .replace(/\//g, SEPARATOR_ESCAPE)
  }
}
