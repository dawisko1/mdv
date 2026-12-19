import { ObservabilityTokens } from '@mdv/observability'
import type { MutableContainer, ServiceProvider } from '@mdv/ioc'
import { EventBus } from './event-bus'
import { EventTokens } from './tokens'

/**
 * Registers the event bus in the container.
 *
 * Installed early: everything that announces or listens resolves it, and a
 * provider that subscribes at boot needs it to already exist.
 */
export class EventServiceProvider implements ServiceProvider {
  /** {@inheritDoc @mdv/ioc#ServiceProvider.name} */
  public readonly name = 'events'

  /** {@inheritDoc @mdv/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(
      EventTokens.Bus,
      (c) => new EventBus(c.resolve(ObservabilityTokens.Logger).child('events')),
    )
  }
}
