import type { Disposer } from '@xmled/common'

/**
 * Collection of contributions gathered from several providers, used where the
 * container must expose "all implementations of X" rather than a single one.
 *
 * @typeParam T - Type of contribution.
 */
export class Registry<T> {
  private readonly entries: T[] = []

  /**
   * Adds a contribution.
   *
   * @param entry - Contribution to add.
   * @returns A handle removing the contribution again.
   */
  public add(entry: T): Disposer {
    this.entries.push(entry)
    return () => {
      const index = this.entries.indexOf(entry)
      if (index >= 0) {
        this.entries.splice(index, 1)
      }
    }
  }

  /**
   * Lists the registered contributions.
   *
   * @returns A snapshot of the contributions in registration order.
   */
  public all(): readonly T[] {
    return [...this.entries]
  }

  /**
   * Counts the registered contributions.
   *
   * @returns The number of contributions.
   */
  public get size(): number {
    return this.entries.length
  }
}
