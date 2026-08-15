import type { Disposer } from '@xmled/common'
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

  /**
   * Creates a container, optionally inheriting from a parent.
   *
   * @param parent - Container consulted when a token is not bound locally.
   */
  public constructor(private readonly parent?: ServiceContainer) {}

  /** {@inheritDoc MutableContainer.bind} */
  public bind<T>(key: Token<T>, resolver: Resolver<T>): void {
    this.bindings.set(key, { resolver: resolver as Resolver<unknown>, shared: false })
  }

  /** {@inheritDoc MutableContainer.singleton} */
  public singleton<T>(key: Token<T>, resolver: Resolver<T>): void {
    this.bindings.set(key, { resolver: resolver as Resolver<unknown>, shared: true })
  }

  /** {@inheritDoc MutableContainer.value} */
  public value<T>(key: Token<T>, instance: T): void {
    this.bindings.set(key, { resolver: () => instance, shared: true })
    this.instances.set(key, instance)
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
