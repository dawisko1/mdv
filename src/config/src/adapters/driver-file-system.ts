import type { FileEntry, FileSystemPort } from '@mdv/common'
import type { StorageFacade } from '@mdv/storage/abstractions'

/**
 * Serves the narrow file port from the storage domain.
 *
 * `FileSystemPort` is what the editor, the index and the file tree need — read
 * a file, list a folder — and it stays deliberately smaller than
 * `StorageDriver`, which additionally creates, moves and deletes. Reading
 * through the facade rather than reaching for the driver keeps one entry point
 * into the domain, and means every read the product performs is measured by
 * the same instrument.
 */
export class DriverFileSystem implements FileSystemPort {
  /**
   * Creates the adapter.
   *
   * @param storage - Facade of the storage domain.
   */
  public constructor(private readonly storage: StorageFacade) {}

  /** {@inheritDoc @mdv/common#FileSystemPort.read} */
  public read(path: string): Promise<string> {
    return this.storage.read(path)
  }

  /** {@inheritDoc @mdv/common#FileSystemPort.write} */
  public write(path: string, contents: string): Promise<void> {
    return this.storage.write(path, contents)
  }

  /** {@inheritDoc @mdv/common#FileSystemPort.measure} */
  public measure(path: string): Promise<number> {
    return this.storage.measure(path)
  }

  /** {@inheritDoc @mdv/common#FileSystemPort.readRange} */
  public readRange(path: string, start: number, end: number): Promise<string> {
    return this.storage.readRange(path, start, end)
  }

  /** {@inheritDoc @mdv/common#FileSystemPort.exists} */
  public exists(path: string): Promise<boolean> {
    return this.storage.exists(path)
  }

  /** {@inheritDoc @mdv/common#FileSystemPort.list} */
  public async list(path: string): Promise<readonly FileEntry[]> {
    const children = await this.storage.children(path)
    return children.map((node) => ({
      path: node.path,
      name: node.name,
      directory: node.kind === 'folder',
    }))
  }
}
