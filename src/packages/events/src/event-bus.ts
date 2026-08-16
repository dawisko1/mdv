import type { Disposer } from '@xmled/common'
import type { Logger } from '@xmled/observability/abstractions'
import type { EventType } from './event-type'

/**
 * Receives one announced fact.
 *
 * Declared as returning nothing, which is the point: a subscriber has no answer
 * to give. TypeScript still lets an `async` listener satisfy it, so the bus
 * treats whatever comes back as something that might yet fail.
 *
 * @typeParam T - Payload the event carries.
 */
export type EventListener<T> = (payload: T) => void

/**
 * Where facts are announced, and where anyone who cares hears about them.
 *
 * The third of the product's three lanes (ADR 027). It exists for the case
 * where a component has something to say and no business knowing who acts on
 * it: storage announces that a file appeared, and whether that refreshes a
 * graph, an index, both, or nothing at all is not storage's concern.
 *
 * The constraints are what make it safe to have at all:
 *
 * - **Facts, not commands.** Nothing returns a value, so nothing can be
 *   waiting for an answer. If a caller needs one, it needs the other lane.
 * - **No subscriber is load-bearing.** If nobody listens, the publisher is
 *   still correct. A feature that only works because something happened to
 *   subscribe belongs in the container.
 * - **A failed listener is contained.** One subscriber throwing must not stop
 *   the others or the publisher; it is recorded and the rest still run. A
 *   subscriber that does its work asynchronously is contained the same way:
 *   rejecting later is still the bystander failing, not the publisher.
 * - **Delivery is synchronous and in subscription order**, so a test can
 *   publish and assert on the next line.
 */
export class EventBus {
  private readonly listeners = new Map<string, Set<EventListener<never>>>()

  /**
   * Creates the bus.
   *
   * @param logger - Instrument a failing subscriber is reported through.
   */
  public constructor(private readonly logger: Logger) {}

  /**
   * Announces that something happened.
   *
   * @typeParam T - Payload the event carries.
   * @param type - Event being announced.
   * @param event - Payload handed to every subscriber.
   */
  public publish<T>(type: EventType<T>, event: T): void {
    const subscribed = this.listeners.get(type.name)
    if (!subscribed) {
      return
    }
    for (const listener of [...subscribed]) {
      // Contained on purpose: a subscriber is a bystander, and a bystander
      // must not be able to break the thing that spoke.
      const outcome = this.logger.unsafe<unknown>(
        `event.${type.name}`,
        () => (listener as EventListener<T>)(event) as unknown,
        { context: { event: type.name } },
      )
      this.containLater(type.name, outcome)
    }
  }

  /**
   * Extends the failure boundary over a subscriber that answers later.
   *
   * A listener returns `void`, so one that reaches storage hands back a promise
   * nobody looks at. `unsafe` has already returned by the time that promise
   * rejects, and an unhandled rejection takes down the whole process — the
   * publisher killed by a bystander, which is the one thing the bus forbids.
   *
   * @param name - Event being delivered, recorded with the failure.
   * @param outcome - Whatever the listener returned.
   */
  private containLater(name: string, outcome: unknown): void {
    if (!(outcome instanceof Promise)) {
      return
    }
    outcome.catch((thrown: unknown) => {
      this.logger.error(`event.${name} subscriber failed`, {
        event: name,
        reason: thrown instanceof Error ? thrown.message : String(thrown),
      })
    })
  }

  /**
   * Registers interest in an event.
   *
   * @typeParam T - Payload the event carries.
   * @param type - Event to listen for.
   * @param listener - Called with each payload announced.
   * @returns A handle removing the listener.
   */
  public subscribe<T>(type: EventType<T>, listener: EventListener<T>): Disposer {
    const subscribed = this.listeners.get(type.name) ?? new Set<EventListener<never>>()
    subscribed.add(listener as EventListener<never>)
    this.listeners.set(type.name, subscribed)
    return () => {
      subscribed.delete(listener as EventListener<never>)
      if (subscribed.size === 0) {
        this.listeners.delete(type.name)
      }
    }
  }

  /**
   * Counts the subscribers of an event.
   *
   * For diagnostics: "who is listening" is the question a bus makes hard to
   * answer, so it is worth being able to ask.
   *
   * @param type - Event to count.
   * @returns The number of registered listeners.
   */
  public subscriberCount(type: EventType<unknown>): number {
    return this.listeners.get(type.name)?.size ?? 0
  }
}
