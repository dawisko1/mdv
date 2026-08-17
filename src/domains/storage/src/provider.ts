import { EventTokens } from '@xmled/events/abstractions'
import { ObservabilityTokens } from '@xmled/observability/abstractions'
import { asText, type MutableContainer, type ServiceProvider } from '@xmled/ioc'
import { StorageFacade } from './facade/storage-facade'
import { NodeService } from './services/node-service'
import { StorageService } from './services/storage-service'
import { StorageTokens } from './tokens'

/**
 * Registers the storage domain in the container.
 *
 * The driver is deliberately left unbound: there is no sensible default,
 * because "the file system" means something different in every host this
 * product runs in. A host binds {@link StorageTokens.Driver} and everything
 * above it is identical.
 */
export class StorageServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'storage'

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(
      StorageTokens.Facade,
      (c) =>
        new StorageFacade(
          new StorageService(
            c.resolve(StorageTokens.Driver),
            new NodeService(c.resolve(StorageTokens.Driver)),
            c.resolve(ObservabilityTokens.Logger).child('storage'),
            c.resolve(EventTokens.Bus),
          ),
          c.resolve(StorageTokens.Driver),
        ),
    )
    this.offerCapabilities(container)
  }

  /**
   * States what this domain can be asked to do.
   *
   * Declared here, by the domain that owns the intents, rather than listed
   * somewhere central: a host that never installs storage offers none of this,
   * and nothing has to be edited for that to be true (ADR 033). Each `invoke`
   * resolves the facade when it runs, so declaring them costs no construction.
   */
  private offerCapabilities(container: MutableContainer): void {
    const storage = (): StorageFacade => container.resolve(StorageTokens.Facade)

    container.capability({
      id: 'storage.list',
      summary: 'Lists the files and folders directly inside a folder.',
      inputs: [
        { name: 'path', summary: 'Absolute path of the folder', type: 'string', required: true },
      ],
      invoke: async (input) => storage().children(asText(input.path)),
    })
    container.capability({
      id: 'storage.read',
      summary: 'Reads the text of a file.',
      inputs: [
        { name: 'path', summary: 'Absolute path of the file', type: 'string', required: true },
      ],
      invoke: async (input) => storage().read(asText(input.path)),
    })
    container.capability({
      id: 'storage.create',
      summary: 'Creates a file or a folder inside a folder.',
      mutates: true,
      inputs: [
        { name: 'parentPath', summary: 'Folder it goes in', type: 'string', required: true },
        { name: 'name', summary: 'Name of the new node', type: 'string', required: true },
        { name: 'kind', summary: '"file" or "folder"', type: 'string', required: true },
        { name: 'contents', summary: 'Initial text, for a file', type: 'string' },
      ],
      invoke: async (input) =>
        storage().create({
          parentPath: asText(input.parentPath),
          name: asText(input.name),
          kind: asText(input.kind) === 'folder' ? 'folder' : 'file',
          contents: input.contents === undefined ? '' : asText(input.contents),
        }),
    })
    container.capability({
      id: 'storage.write',
      summary: 'Replaces the text of a file.',
      mutates: true,
      inputs: [
        { name: 'path', summary: 'Absolute path of the file', type: 'string', required: true },
        { name: 'contents', summary: 'Text to store', type: 'string', required: true },
      ],
      invoke: async (input) => storage().write(asText(input.path), asText(input.contents)),
    })
  }
}
