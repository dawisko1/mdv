import { Events, EventTokens } from '@xmled/events'
import type { Container, ServiceProvider } from '@xmled/ioc'
import { NotificationTokens } from '@xmled/notifications'

/**
 * Turns announced facts into messages for the user.
 *
 * This is what the third lane buys. Anything can say "tell the user this" by
 * announcing {@link Events.MessageRaised} without holding the notification
 * centre, and the decision that certain facts are worth mentioning at all —
 * a document created out of a broken link, for instance — lives in one place
 * instead of at every call site that might cause one (ADR 027).
 */
export class NotificationBridgeServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'notification-bridge'

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(): void {
    // Nothing to bind: this provider exists for what it subscribes to.
  }

  /** {@inheritDoc @xmled/ioc#ServiceProvider.boot} */
  public boot(container: Container): void {
    const events = container.resolve(EventTokens.Bus)
    const centre = container.resolve(NotificationTokens.Centre)

    events.subscribe(Events.MessageRaised, (message) => {
      centre.notify(message)
    })
  }
}
