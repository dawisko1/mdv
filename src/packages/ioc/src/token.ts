declare const brand: unique symbol

/**
 * Type-carrying key naming one abstraction inside the container.
 *
 * @typeParam T - Contract the token resolves to.
 */
export type Token<T> = symbol & { readonly [brand]?: T }

/**
 * Declares an abstraction the container can resolve.
 *
 * @param description - Human readable name, used in diagnostics.
 * @returns A token bound to the contract `T`.
 */
export function token<T>(description: string): Token<T> {
  return Symbol(description) as Token<T>
}

/**
 * Reads the description of a token.
 *
 * @param key - Token to describe.
 * @returns The description given at declaration time.
 */
export function describeToken(key: Token<unknown>): string {
  return key.description ?? '<anonymous token>'
}
