/**
 * Events.
 *
 * The lane for facts. A publisher announces that something happened and does
 * not learn who acted on it; a subscriber reacts without the publisher gaining
 * a dependency on it. Everything that needs an answer, or needs to be sure it
 * was handled, uses the container instead (ADR 027).
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: `abstractions` exports this name as a type.
export { EventBus } from './event-bus'
export * from './provider'
