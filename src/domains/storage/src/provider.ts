import { EventTokens } from '@xmled/events/abstractions'
import { ObservabilityTokens } from '@xmled/observability/abstractions'
import type { MutableContainer, ServiceProvider } from '@xmled/ioc'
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
  }
}
