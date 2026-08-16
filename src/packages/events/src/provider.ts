import { ObservabilityTokens } from '@xmled/observability'
import type { MutableContainer, ServiceProvider } from '@xmled/ioc'
import { EventBus } from './event-bus'
import { EventTokens } from './tokens'

/**
 * Registers the event bus in the container.
 *
 * Installed early: everything that announces or listens resolves it, and a
 * provider that subscribes at boot needs it to already exist.
 */
export class EventServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'events'

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(
      EventTokens.Bus,
      (c) => new EventBus(c.resolve(ObservabilityTokens.Logger).child('events')),
    )
  }
}
