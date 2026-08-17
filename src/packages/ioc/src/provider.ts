import type { Container, MutableContainer } from './container'

/**
 * Registration unit owned by a package, domain, or app.
 *
 * A provider is the only place allowed to name concrete implementations: it
 * translates abstractions into constructions, keeping the rest of the system
 * dependent on tokens alone.
 */
export interface ServiceProvider {
  /** Diagnostic name of the provider. */
  readonly name: string

  /**
   * Declares the bindings owned by this provider.
   *
   * @param container - Container receiving the bindings.
   */
  register(container: MutableContainer): void

  /**
   * Runs side effects once every provider has registered.
   *
   * @param container - Fully populated container.
   */
  boot?(container: Container): void | Promise<void>
}

/**
 * Registers then boot a list of providers in order.
 *
 * @param container - Container receiving every binding.
 * @param providers - Providers to install.
 * @returns A promise resolved once every provider has booted.
 */
export async function installProviders(
  container: MutableContainer,
  providers: readonly ServiceProvider[],
): Promise<void> {
  for (const provider of providers) {
    provider.register(container)
    container.announce({ kind: 'provider-registered', provider: provider.name })
  }
  for (const provider of providers) {
    await provider.boot?.(container)
    container.announce({ kind: 'provider-booted', provider: provider.name })
  }
  // Last, and once: anything waiting for a complete application — the agent
  // reading the capabilities it may use — has no other point to wait for.
  container.announce({ kind: 'booted', providers: providers.map((provider) => provider.name) })
}
