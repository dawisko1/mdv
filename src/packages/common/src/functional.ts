/**
 * A function that cancels a previously scheduled or registered effect.
 */
export type Disposer = () => void

/**
 * A callable that delays execution until the input has settled.
 *
 * @typeParam TArgs - Argument tuple of the wrapped function.
 */
export interface Debounced<TArgs extends readonly unknown[]> {
  /** Schedules a call, replacing any pending one. */
  (...args: TArgs): void
  /** Drops the pending call, if any. */
  cancel: Disposer
}

/**
 * Delays a call until the given quiet period has elapsed.
 *
 * @param action - Function to defer.
 * @param waitMs - Quiet period in milliseconds.
 * @returns The debounced function together with its cancel handle.
 */
export function debounce<TArgs extends readonly unknown[]>(
  action: (...args: TArgs) => void,
  waitMs: number,
): Debounced<TArgs> {
  let handle: ReturnType<typeof setTimeout> | undefined

  const debounced = (...args: TArgs): void => {
    if (handle !== undefined) {
      clearTimeout(handle)
    }
    handle = setTimeout(() => {
      handle = undefined
      action(...args)
    }, waitMs)
  }

  debounced.cancel = (): void => {
    if (handle !== undefined) {
      clearTimeout(handle)
      handle = undefined
    }
  }

  return debounced
}

/**
 * Caches the result of a zero-argument factory.
 *
 * @param factory - Producer evaluated at most once.
 * @returns A function returning the memoised value.
 */
export function once<T>(factory: () => T): () => T {
  let evaluated = false
  let value: T
  return (): T => {
    if (!evaluated) {
      value = factory()
      evaluated = true
    }
    return value
  }
}
