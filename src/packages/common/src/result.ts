/**
 * A successful outcome carrying a value.
 *
 * @typeParam T - Type of the produced value.
 */
export interface Ok<T> {
  readonly ok: true
  readonly value: T
}

/**
 * A failed outcome carrying an error.
 *
 * @typeParam E - Type of the failure description.
 */
export interface Err<E> {
  readonly ok: false
  readonly error: E
}

/**
 * Explicit success/failure union used instead of exceptions for expected
 * failures such as invalid user input.
 *
 * @typeParam T - Type of the produced value.
 * @typeParam E - Type of the failure description.
 */
export type Result<T, E = Error> = Ok<T> | Err<E>

/**
 * Wraps a value in a successful result.
 *
 * @param value - Value to carry.
 * @returns A successful result.
 */
export function ok<T>(value: T): Ok<T> {
  return { ok: true, value }
}

/**
 * Wraps an error in a failed result.
 *
 * @param error - Failure description to carry.
 * @returns A failed result.
 */
export function err<E>(error: E): Err<E> {
  return { ok: false, error }
}

/**
 * Narrows a result to its successful branch.
 *
 * @param result - Result to inspect.
 * @returns True when the result succeeded.
 */
export function isOk<T, E>(result: Result<T, E>): result is Ok<T> {
  return result.ok
}

/**
 * Narrows a result to its failed branch.
 *
 * @param result - Result to inspect.
 * @returns True when the result failed.
 */
export function isErr<T, E>(result: Result<T, E>): result is Err<E> {
  return !result.ok
}

/**
 * Returns the carried value or a fallback when the result failed.
 *
 * @param result - Result to unwrap.
 * @param fallback - Value returned for a failed result.
 * @returns The value or the fallback.
 */
export function unwrapOr<T, E>(result: Result<T, E>, fallback: T): T {
  return result.ok ? result.value : fallback
}

/**
 * Applies a transformation to the value of a successful result.
 *
 * @param result - Result to map.
 * @param transform - Transformation applied to a successful value.
 * @returns A result carrying the transformed value, or the original failure.
 */
export function mapResult<T, U, E>(result: Result<T, E>, transform: (value: T) => U): Result<U, E> {
  return result.ok ? ok(transform(result.value)) : result
}
