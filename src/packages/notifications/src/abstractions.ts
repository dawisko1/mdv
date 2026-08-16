/**
 * Stable surface of the notifications package.
 *
 * Intents, edges, and the token to resolve the centre by. The centre appears
 * as a **type**: the container owns exactly one, and a consumer that built its
 * own would raise messages into a centre nothing renders — a bug that looks
 * like silence rather than like a failure (ADR 023).
 *
 * @packageDocumentation
 */
export * from './model'
export * from './tokens'

export type { NotificationCentre } from './notification-centre'
