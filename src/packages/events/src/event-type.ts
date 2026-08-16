/** Carries the payload type without existing at run time. */
declare const payload: unique symbol

/**
 * A kind of fact that can be announced.
 *
 * The same idea as a container token, for the other lane: a token says "I need
 * one of these", an event type says "this happened". Both carry their type
 * without carrying an implementation, so a publisher and a subscriber agree on
 * a payload without either importing the other.
 *
 * @typeParam T - Payload the event carries.
 */
export interface EventType<T> {
  /** Dotted name, used in records and when debugging. */
  readonly name: string
  /** Phantom field: present to the type system, absent at run time. */
  readonly [payload]?: T
}

/**
 * Declares an event.
 *
 * The name is dotted and **past tense** — `storage.node.created`, not
 * `storage.create.node`. That is the whole discipline of this lane: an event
 * states something that has already happened and nobody is obliged to care. A
 * name in the imperative is a command, and a command belongs in the container
 * where exactly one implementation answers for it.
 *
 * @typeParam T - Payload the event carries.
 * @param name - Dotted, past-tense name.
 * @returns The declared event type.
 */
export function eventType<T>(name: string): EventType<T> {
  return { name }
}
