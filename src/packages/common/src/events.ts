import type { Disposer } from './functional'

/**
 * Receives values published by an {@link Emitter}.
 *
 * @typeParam T - Type of the published value.
 */
export type Listener<T> = (value: T) => void

/**
 * Read-only side of an {@link Emitter}, handed to consumers.
 *
 * @typeParam T - Type of the published value.
 */
export interface Observable<T> {
  /**
   * Registers a listener.
   *
   * @param listener - Callback invoked on every publication.
   * @returns A handle removing the listener.
   */
  subscribe(listener: Listener<T>): Disposer
}

/**
 * Minimal synchronous publisher used by stores and registries.
 *
 * @typeParam T - Type of the published value.
 */
export class Emitter<T> implements Observable<T> {
  private readonly listeners = new Set<Listener<T>>()

  /**
   * Registers a listener.
   *
   * @param listener - Callback invoked on every publication.
   * @returns A handle removing the listener.
   */
  public subscribe(listener: Listener<T>): Disposer {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /**
   * Publishes a value to every registered listener.
   *
   * @param value - Value handed to the listeners.
   */
  public emit(value: T): void {
    for (const listener of [...this.listeners]) {
      listener(value)
    }
  }

  /**
   * Drops every registered listener.
   */
  public clear(): void {
    this.listeners.clear()
  }
}
