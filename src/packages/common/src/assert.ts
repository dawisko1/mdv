/**
 * Error thrown when an invariant of the system is violated.
 */
export class InvariantError extends Error {
  /**
   * Creates an invariant violation error.
   *
   * @param message - Description of the broken invariant.
   */
  public constructor(message: string) {
    super(message)
    this.name = 'InvariantError'
  }
}

/**
 * Asserts a condition that must hold for the program to be correct.
 *
 * @param condition - Condition expected to be true.
 * @param message - Description used when the condition fails.
 * @throws InvariantError when the condition is false.
 */
export function invariant(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new InvariantError(message)
  }
}

/**
 * Asserts that a value is neither `null` nor `undefined`.
 *
 * @param value - Value to check.
 * @param message - Description used when the value is missing.
 * @returns The value, narrowed to a defined type.
 * @throws InvariantError when the value is missing.
 */
export function required<T>(value: T | null | undefined, message: string): T {
  invariant(value !== null && value !== undefined, message)
  return value
}

/**
 * Marks a branch that should be unreachable, giving exhaustiveness checks.
 *
 * @param value - Value the compiler proved to be of the type `never`.
 * @param message - Description used in the thrown error.
 * @throws InvariantError always.
 */
export function unreachable(value: never, message = 'Unreachable branch reached'): never {
  throw new InvariantError(`${message}: ${String(value)}`)
}

/**
 * Converts an unknown thrown value into an `Error` instance.
 *
 * @param thrown - Value caught in a `catch` clause.
 * @returns An error describing the thrown value.
 */
export function toError(thrown: unknown): Error {
  return thrown instanceof Error ? thrown : new Error(String(thrown))
}
