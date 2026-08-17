/**
 * Inversion of control primitives.
 *
 * The container is the single source of truth mapping an abstraction (a
 * {@link Token}) to the concrete implementation that fulfils it. Nothing
 * outside a {@link ServiceProvider} may construct a concrete service.
 *
 * @packageDocumentation
 */
export * from './token'
export * from './capability'
export * from './container'
export * from './provider'
export * from './factory'
export * from './registry'
export * from './core-tokens'
