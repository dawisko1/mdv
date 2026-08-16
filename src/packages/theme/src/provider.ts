import type { MutableContainer, ServiceProvider } from '@xmled/ioc'
import type { Theme } from './theme'
import { ThemeService } from './theme-service'
import { ThemeTokens } from './tokens'

/**
 * What the host tells the theme package at boot.
 */
export interface ThemeProviderOptions {
  /** Themes on offer, the shipped set by default. */
  readonly themes?: readonly Theme[]
}

/**
 * Registers theming in the container.
 */
export class ThemeServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'theme'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: ThemeProviderOptions = {}) {}

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(ThemeTokens.Themes, () => new ThemeService(this.options.themes))
  }
}
