import type { MutableContainer, ServiceProvider } from '@xmled/ioc'
import { AuthFacade } from './facade/auth-facade'
import { DocumentFacade } from './facade/document-facade'
import { AuthService } from './services/auth-service'
import { DocumentService } from './services/document-service'
import { ApiTokens } from './tokens'

/**
 * Settings the host application gives the API domain.
 */
export interface ApiProviderOptions {
  /** Lifetime of an access token, in seconds. */
  readonly accessTtl: number
  /** The shortest password the product accepts. */
  readonly minPasswordLength: number
}

/**
 * Registers the API domain in the container.
 *
 * The repositories, the hasher, and the token issuer are left unbound: the
 * server supplies real implementations, tests supply fakes.
 */
export class ApiServiceProvider implements ServiceProvider {
  /** {@inheritDoc ServiceProvider.name} */
  public readonly name = 'api'

  /**
   * Creates the provider.
   *
   * @param options - Settings supplied by the configuration layer.
   */
  public constructor(private readonly options: ApiProviderOptions) {}

  /** {@inheritDoc ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(
      ApiTokens.AuthService,
      (c) =>
        new AuthService(
          c.resolve(ApiTokens.Accounts),
          c.resolve(ApiTokens.Hasher),
          c.resolve(ApiTokens.Tokens),
          this.options.accessTtl,
          this.options.minPasswordLength,
        ),
    )
    container.singleton(ApiTokens.Auth, (c) => new AuthFacade(c.resolve(ApiTokens.AuthService)))
    container.singleton(
      ApiTokens.DocumentService,
      (c) => new DocumentService(c.resolve(ApiTokens.DocumentStore)),
    )
    container.singleton(
      ApiTokens.Documents,
      (c) => new DocumentFacade(c.resolve(ApiTokens.DocumentService)),
    )
  }
}
