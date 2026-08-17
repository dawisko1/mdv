import { Emitter, type Disposer, type Observable } from '@xmled/common'
import type { Capability, ContainerEvent } from './capability'
import { describeToken, type Token } from './token'

/**
 * Builds a concrete instance from the abstractions available in the container.
 *
 * @typeParam T - Contract produced by the resolver.
 */
export type Resolver<T> = (container: Container) => T

/**
 * Read-only view of the container, handed to services that must resolve
 * collaborators lazily.
 */
export interface Container {
  /**
   * Resolves the concrete implementation registered for an abstraction.
   *
   * @param key - Token naming the abstraction.
   * @returns The bound implementation.
   * @throws BindingNotFoundError when nothing is registered for the token.
   */
  resolve<T>(key: Token<T>): T

  /**
   * Tests whether an abstraction has a binding.
   *
   * @param key - Token naming the abstraction.
   * @returns True when the token can be resolved.
   */
  has(key: Token<unknown>): boolean

  /**
   * Lists everything the installed domains have offered to do.
   *
   * @returns The capabilities registered so far, including a parent's.
   */
  capabilities(): readonly Capability[]

  /**
   * Announcements about the container itself.
   *
   * Anything wanting to react to the product assembling itself — a diagnostic
   * view, the agent learning its skills, a future extension host — attaches
   * here rather than being called from the composition root.
   */
  readonly lifecycle: Observable<ContainerEvent>
}

/**
 * Writable container used during registration.
 */
export interface MutableContainer extends Container {
  /**
   * Binds an abstraction to a resolver invoked on every resolution.
   *
   * @param key - Token naming the abstraction.
   * @param resolver - Builds the implementation.
   */
  bind<T>(key: Token<T>, resolver: Resolver<T>): void

  /**
   * Binds an abstraction to a resolver invoked at most once.
   *
   * @param key - Token naming the abstraction.
   * @param resolver - Builds the implementation.
   */
  singleton<T>(key: Token<T>, resolver: Resolver<T>): void

  /**
   * Binds an abstraction to an already constructed value.
   *
   * @param key - Token naming the abstraction.
   * @param value - Instance handed to every consumer.
   */
  value<T>(key: Token<T>, value: T): void

  /**
   * Offers an intent to whoever is looking for one.
   *
   * Called by the owner of the intent, during its own boot. The container
   * never goes looking, so what it holds is exactly what was installed.
   *
   * @param capability - Intent being offered.
   */
  capability(capability: Capability): void

  /**
   * Announces something that happened to the container.
   *
   * @param event - Past-tense fact about the container.
   */
  announce(event: ContainerEvent): void

  /**
   * Creates a child container inheriting every binding of this one.
   *
   * @returns The scoped container.
   */
  createScope(): MutableContainer

  /**
   * Releases singletons implementing a `dispose` method.
   */
  dispose(): void
}

/**
 * Raised when an unregistered abstraction is resolved.
 */
export class BindingNotFoundError extends Error {
  /**
   * Creates the error.
   *
   * @param key - Token that could not be resolved.
   */
  public constructor(key: Token<unknown>) {
    super(`No binding registered for ${describeToken(key)}`)
    this.name = 'BindingNotFoundError'
  }
}

/**
 * Raised when resolving a token re-enters itself.
 */
export class CircularDependencyError extends Error {
  /**
   * Creates the error.
   *
   * @param chain - Resolution chain that closed the cycle.
   */
  public constructor(chain: readonly Token<unknown>[]) {
    super(`Circular dependency: ${chain.map(describeToken).join(' -> ')}`)
    this.name = 'CircularDependencyError'
  }
}

interface Binding<T> {
  readonly resolver: Resolver<T>
  readonly shared: boolean
}

interface Disposable {
  dispose(): void
}

function isDisposable(candidate: unknown): candidate is Disposable {
  return (
    typeof candidate === 'object' &&
    candidate !== null &&
    typeof (candidate as Disposable).dispose === 'function'
  )
}

/**
 * Default container implementation: a registry of tokens to resolvers with
 * singleton caching, scoping, and cycle detection.
 */
export class ServiceContainer implements MutableContainer {
  private readonly bindings = new Map<Token<unknown>, Binding<unknown>>()

  private readonly instances = new Map<Token<unknown>, unknown>()

  private readonly resolving: Token<unknown>[] = []

  private readonly offered = new Map<string, Capability>()

  private readonly announcements = new Emitter<ContainerEvent>()

  /**
   * Creates a container, optionally inheriting from a parent.
   *
   * @param parent - Container consulted when a token is not bound locally.
   */
  public constructor(private readonly parent?: ServiceContainer) {}

  /** {@inheritDoc Container.lifecycle} */
  public get lifecycle(): Observable<ContainerEvent> {
    return this.announcements
  }

  /** {@inheritDoc MutableContainer.bind} */
  public bind<T>(key: Token<T>, resolver: Resolver<T>): void {
    this.bindings.set(key, { resolver: resolver as Resolver<unknown>, shared: false })
    this.announce({ kind: 'bound', token: describeToken(key) })
  }

  /** {@inheritDoc MutableContainer.singleton} */
  public singleton<T>(key: Token<T>, resolver: Resolver<T>): void {
    this.bindings.set(key, { resolver: resolver as Resolver<unknown>, shared: true })
    this.announce({ kind: 'bound', token: describeToken(key) })
  }

  /** {@inheritDoc MutableContainer.value} */
  public value<T>(key: Token<T>, instance: T): void {
    this.bindings.set(key, { resolver: () => instance, shared: true })
    this.instances.set(key, instance)
    this.announce({ kind: 'bound', token: describeToken(key) })
  }

  /** {@inheritDoc MutableContainer.capability} */
  public capability(capability: Capability): void {
    this.offered.set(capability.id, capability)
    this.announce({ kind: 'capability-registered', capability: capability.id })
  }

  /** {@inheritDoc Container.capabilities} */
  public capabilities(): readonly Capability[] {
    // A child sees what its parent offered, and may shadow it by identifier.
    const merged = new Map<string, Capability>()
    for (const capability of this.parent?.capabilities() ?? []) {
      merged.set(capability.id, capability)
    }
    for (const [id, capability] of this.offered) {
      merged.set(id, capability)
    }
    return [...merged.values()]
  }

  /** {@inheritDoc MutableContainer.announce} */
  public announce(event: ContainerEvent): void {
    this.announcements.emit(event)
    // A scope is part of the same application, so a listener attached to the
    // root hears what happens inside one without having to find it first.
    this.parent?.announce(event)
  }

  /** {@inheritDoc Container.has} */
  public has(key: Token<unknown>): boolean {
    return this.bindings.has(key) || (this.parent?.has(key) ?? false)
  }

  /** {@inheritDoc Container.resolve} */
  public resolve<T>(key: Token<T>): T {
    const binding = this.bindings.get(key) as Binding<T> | undefined
    if (!binding) {
      if (this.parent) {
        return this.parent.resolve(key)
      }
      throw new BindingNotFoundError(key)
    }
    if (binding.shared && this.instances.has(key)) {
      return this.instances.get(key) as T
    }
    if (this.resolving.includes(key)) {
      throw new CircularDependencyError([...this.resolving, key])
    }
    this.resolving.push(key)
    try {
      const instance = binding.resolver(this)
      if (binding.shared) {
        this.instances.set(key, instance)
      }
      return instance
    } finally {
      this.resolving.pop()
    }
  }

  /** {@inheritDoc MutableContainer.createScope} */
  public createScope(): MutableContainer {
    return new ServiceContainer(this)
  }

  /** {@inheritDoc MutableContainer.dispose} */
  public dispose(): void {
    for (const instance of this.instances.values()) {
      if (isDisposable(instance)) {
        instance.dispose()
      }
    }
    this.instances.clear()
    this.bindings.clear()
  }

  /**
   * Registers a callback removing a binding again, used by hot reload.
   *
   * @param key - Token to forget.
   * @returns A handle dropping the binding and its cached instance.
   */
  public forgettable(key: Token<unknown>): Disposer {
    return () => {
      this.bindings.delete(key)
      this.instances.delete(key)
    }
  }
}
