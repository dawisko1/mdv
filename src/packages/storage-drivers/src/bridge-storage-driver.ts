import {
  fullCapabilities,
  type NodeKind,
  type StorageCapabilities,
  type StorageDriver,
  type StorageNode,
} from '@xmled/storage/abstractions'

/**
 * The storage half of a host bridge.
 *
 * A renderer cannot touch a disk, so it names an operation and something on
 * the other side of the bridge performs it. The shape mirrors
 * {@link StorageDriver} because there is nothing to translate: the bridge is a
 * wire, not a boundary of its own.
 */
export interface StorageBridge {
  /** Lists the children of a folder. */
  list(path: string): Promise<readonly StorageNode[]>
  /** Reads a file as UTF-8 text. */
  read(path: string): Promise<string>
  /** Writes UTF-8 text. */
  write(path: string, contents: string): Promise<void>
  /** Creates a folder and any missing parent. */
  createFolder(path: string): Promise<void>
  /** Removes a node. */
  remove(path: string, kind: NodeKind, recursive: boolean): Promise<void>
  /** Moves a node. */
  move(from: string, to: string): Promise<void>
  /** Tests whether a path exists. */
  exists(path: string): Promise<boolean>
  /** Shows the host's folder picker. */
  browse(): Promise<string | null>
  /** Measures a file without reading it. */
  measure(path: string): Promise<number>
  /** Reads part of a file. */
  readRange(path: string, start: number, end: number): Promise<string>
  /** Replaces part of a file, leaving the rest untouched. */
  replaceRange(path: string, start: number, end: number, text: string): Promise<void>
}

/**
 * Storage served by a host bridge, for a renderer with no direct access.
 *
 * The privilege boundary is real and stays where it was: the other side is
 * the only place that knows a real path, and it is the only place that decides
 * whether an operation is allowed.
 */
export class BridgeStorageDriver implements StorageDriver {
  /** {@inheritDoc @xmled/storage#StorageDriver.name} */
  public readonly name = 'bridge'

  /** {@inheritDoc @xmled/storage#StorageDriver.capabilities} */
  public readonly capabilities: StorageCapabilities = fullCapabilities

  /**
   * Creates the driver.
   *
   * @param bridge - Storage half of the host bridge.
   */
  public constructor(private readonly bridge: StorageBridge) {}

  /** {@inheritDoc @xmled/storage#StorageDriver.list} */
  public list(path: string): Promise<readonly StorageNode[]> {
    return this.bridge.list(path)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.read} */
  public read(path: string): Promise<string> {
    return this.bridge.read(path)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.write} */
  public write(path: string, contents: string): Promise<void> {
    return this.bridge.write(path, contents)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.createFolder} */
  public createFolder(path: string): Promise<void> {
    return this.bridge.createFolder(path)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.remove} */
  public remove(path: string, kind: NodeKind, recursive: boolean): Promise<void> {
    return this.bridge.remove(path, kind, recursive)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.move} */
  public move(from: string, to: string): Promise<void> {
    return this.bridge.move(from, to)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.exists} */
  public exists(path: string): Promise<boolean> {
    return this.bridge.exists(path)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.measure} */
  public measure(path: string): Promise<number> {
    return this.bridge.measure(path)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.readRange} */
  public readRange(path: string, start: number, end: number): Promise<string> {
    return this.bridge.readRange(path, start, end)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.replaceRange} */
  public replaceRange(path: string, start: number, end: number, text: string): Promise<void> {
    return this.bridge.replaceRange(path, start, end, text)
  }

  /** {@inheritDoc @xmled/storage#StorageDriver.browse} */
  public browse(): Promise<string | null> {
    return this.bridge.browse()
  }
}
