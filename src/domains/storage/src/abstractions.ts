/**
 * Stable surface of the storage domain.
 *
 * Value objects, intents, the driver contract, and the tokens to resolve them
 * by. The facade is a type: the container hands you one (ADR 023).
 *
 * The driver contract lives here rather than behind the full entry point
 * because implementing it is the whole point — a host writes a driver, and the
 * package holding that driver must be able to say so.
 *
 * @packageDocumentation
 */
export * from './model'
export * from './contracts'
export * from './tokens'

export type { StorageFacade } from './facade/storage-facade'
