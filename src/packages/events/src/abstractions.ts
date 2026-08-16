/**
 * Stable surface of the events package.
 *
 * The catalogue, the event type, and the token to resolve the bus by. The bus
 * appears as a **type**: the container owns one, and a second bus would carry
 * announcements nobody has subscribed to (ADR 023).
 *
 * @packageDocumentation
 */
export * from './event-type'
export * from './catalogue'
export * from './tokens'

export type { EventBus, EventListener } from './event-bus'
