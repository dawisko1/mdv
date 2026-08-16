import { CoreTokens, type MutableContainer, type ServiceProvider } from '@xmled/ioc'
import type { NotificationEdge } from './model'
import { NotificationCentre } from './notification-centre'
import { NotificationTokens } from './tokens'

/**
 * What the host tells the notifications package at boot.
 */
export interface NotificationProviderOptions {
  /** Corner notifications gather in; the bottom right by default. */
  readonly edge?: NotificationEdge
}

/**
 * Registers notifications in the container.
 */
export class NotificationServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'notifications'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: NotificationProviderOptions = {}) {}

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.value<NotificationEdge>(NotificationTokens.Edge, this.options.edge ?? 'bottom-right')
    container.singleton(
      NotificationTokens.Centre,
      (c) => new NotificationCentre(c.resolve(CoreTokens.Clock)),
    )
  }
}
