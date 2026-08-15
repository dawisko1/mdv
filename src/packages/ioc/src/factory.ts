import type { Container } from './container'
import type { Token } from './token'

/**
 * Builds instances that need runtime arguments, so the container never has to
 * depend on a concrete constructor.
 *
 * @typeParam T - Product of the factory.
 * @typeParam TArgs - Arguments required to build the product.
 */
export interface Factory<T, TArgs extends readonly unknown[] = []> {
  /**
   * Builds a product.
   *
   * @param args - Runtime arguments of the product.
   * @returns The built product.
   */
  create(...args: TArgs): T
}

/**
 * Adapts a plain function into a {@link Factory}.
 *
 * @param build - Function producing the instance.
 * @returns A factory delegating to the function.
 */
export function factoryOf<T, TArgs extends readonly unknown[] = []>(
  build: (...args: TArgs) => T,
): Factory<T, TArgs> {
  return { create: build }
}

/**
 * Builds a factory that resolves its collaborators from the container at call
 * time, keeping construction lazy.
 *
 * @param container - Container consulted on every call.
 * @param build - Function producing the instance from the container.
 * @returns A factory bound to the container.
 */
export function containerFactory<T, TArgs extends readonly unknown[] = []>(
  container: Container,
  build: (container: Container, ...args: TArgs) => T,
): Factory<T, TArgs> {
  return { create: (...args: TArgs) => build(container, ...args) }
}

/**
 * Declares the token of a factory producing `T`.
 *
 * @typeParam T - Product of the factory.
 * @typeParam TArgs - Arguments required to build the product.
 */
export type FactoryToken<T, TArgs extends readonly unknown[] = []> = Token<Factory<T, TArgs>>
