import { Events, EventTokens } from '@xmled/events'
import type { Container, MutableContainer, ServiceProvider } from '@xmled/ioc'

/**
 * Republishes what the container says about itself onto the event bus.
 *
 * The container has its own observable because it cannot use the bus: the bus
 * is one of the things it builds. That leaves two places to listen, which is
 * one too many for anything downstream, so this provider bridges them — the
 * container stays free of the bus, and a subscriber only ever learns one way
 * of hearing about the product (ADR 027, ADR 033).
 *
 * Registered last, so that by the time it attaches, every other provider has
 * already declared what it offers.
 */
export class ContainerLifecycleServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'container-lifecycle'

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    void container
  }

  /** {@inheritDoc @xmled/ioc#ServiceProvider.boot} */
  public boot(container: Container): void {
    const events = container.resolve(EventTokens.Bus)

    container.lifecycle.subscribe((event) => {
      if (event.kind === 'capability-registered') {
        events.publish(Events.CapabilityRegistered, { capability: event.capability })
      }
      if (event.kind === 'booted') {
        events.publish(Events.ApplicationBooted, {
          providers: event.providers,
          capabilities: container.capabilities().map((capability) => capability.id),
        })
      }
    })
  }
}
