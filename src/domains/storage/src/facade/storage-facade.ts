import type { Observable, Result } from '@xmled/common'
import type { StorageDriver } from '../contracts'
import type {
  CreateNodeIntent,
  DeleteNodeIntent,
  MoveNodeIntent,
  NodeKind,
  OpenFolderIntent,
  RenameNodeIntent,
  StorageCapabilities,
  StorageChange,
  StorageNode,
  StorageRefusal,
  StorageRoot,
} from '../model'
import type { StorageService } from '../services/storage-service'

/**
 * Single entry point of the storage domain.
 *
 * Consumers hand it intents — create this, rename that, move the other — and
 * receive nodes or refusals. Which system carries them out is settled once, in
 * the container, by the driver the host mounts.
 */
export class StorageFacade {
  /**
   * Creates the facade.
   *
   * @param storage - Service carrying out the intents.
   * @param driver - Storage in use, consulted for its capabilities.
   */
  public constructor(
    private readonly storage: StorageService,
    private readonly driver: StorageDriver,
  ) {}

  /** What the storage in use can actually do. */
  public get capabilities(): StorageCapabilities {
    return this.driver.capabilities
  }

  /** Announced after every change, so views never poll. */
  public get changes(): Observable<StorageChange> {
    return this.storage.changes
  }

  /** Folders the user currently has open. */
  public get roots(): readonly StorageRoot[] {
    return this.storage.roots
  }

  /**
   * Opens a folder, asking the user to choose one when the intent names none.
   *
   * @param intent - Folder to open, or a request to choose one.
   * @returns The opened root, or why it could not be opened.
   */
  public openFolder(intent: OpenFolderIntent = {}): Promise<Result<StorageRoot, StorageRefusal>> {
    return this.storage.openFolder(intent)
  }

  /**
   * Closes a folder, leaving its contents untouched.
   *
   * @param rootId - Root to close.
   */
  public closeFolder(rootId: string): void {
    this.storage.closeFolder(rootId)
  }

  /**
   * Lists the children of a folder.
   *
   * @param path - Folder to read.
   * @returns The children, folders first and each group by name.
   */
  public children(path: string): Promise<readonly StorageNode[]> {
    return this.storage.children(path)
  }

  /**
   * Creates a file or a folder.
   *
   * @param intent - What the user asked for.
   * @returns The created node, or why it could not be created.
   */
  public create(intent: CreateNodeIntent): Promise<Result<StorageNode, StorageRefusal>> {
    return this.storage.create(intent)
  }

  /**
   * Renames a node in place.
   *
   * @param intent - What the user asked for.
   * @param kind - Whether the node holds bytes or other nodes.
   * @returns The renamed node, or why it could not be renamed.
   */
  public rename(
    intent: RenameNodeIntent,
    kind: NodeKind,
  ): Promise<Result<StorageNode, StorageRefusal>> {
    return this.storage.rename(intent, kind)
  }

  /**
   * Moves a node into another folder.
   *
   * @param intent - What the user asked for.
   * @param kind - Whether the node holds bytes or other nodes.
   * @returns The moved node, or why it could not be moved.
   */
  public move(
    intent: MoveNodeIntent,
    kind: NodeKind,
  ): Promise<Result<StorageNode, StorageRefusal>> {
    return this.storage.move(intent, kind)
  }

  /**
   * Removes a node.
   *
   * @param intent - What the user asked for.
   * @param kind - Whether the node holds bytes or other nodes.
   * @returns The removed path, or why it could not be removed.
   */
  public remove(intent: DeleteNodeIntent, kind: NodeKind): Promise<Result<string, StorageRefusal>> {
    return this.storage.remove(intent, kind)
  }

  /**
   * Reads a file.
   *
   * @param path - File to read.
   * @returns The contents.
   */
  public read(path: string): Promise<string> {
    return this.storage.read(path)
  }

  /**
   * Writes a file.
   *
   * @param path - File to write.
   * @param contents - Text to store.
   */
  public write(path: string, contents: string): Promise<void> {
    return this.storage.write(path, contents)
  }

  /**
   * Measures a file without reading it.
   *
   * The question that decides how a document is opened, so it has to be
   * answerable on a file far too large to read (ADR 034).
   *
   * @param path - File to measure.
   * @returns Its length in bytes, or zero when the driver cannot say.
   */
  public async measure(path: string): Promise<number> {
    return (await this.driver.measure?.(path)) ?? 0
  }

  /**
   * Reads part of a file.
   *
   * @param path - File to read.
   * @param start - Offset to read from, in bytes.
   * @param end - Offset to read to, exclusive.
   * @returns The text of that range, empty when the driver serves no ranges.
   */
  public async readRange(path: string, start: number, end: number): Promise<string> {
    return (await this.driver.readRange?.(path, start, end)) ?? ''
  }

  /**
   * Tests whether a path exists.
   *
   * @param path - Path to test.
   * @returns True when something is there.
   */
  public exists(path: string): Promise<boolean> {
    return this.storage.exists(path)
  }
}
