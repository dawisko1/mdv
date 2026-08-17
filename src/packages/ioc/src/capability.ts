/**
 * One input a capability accepts.
 */
export interface CapabilityInput {
  /** Name the value is passed under. */
  readonly name: string
  /** What the value means, in one line. */
  readonly summary: string
  /** Shape expected, described plainly rather than as a schema dialect. */
  readonly type: 'string' | 'number' | 'boolean' | 'object'
  /** True when the capability cannot run without it. */
  readonly required?: boolean
}

/**
 * Something the product can be asked to do, described uniformly.
 *
 * A facade is a good entry point for code and a poor one for anything that has
 * to *discover* what the product offers: the methods have different shapes,
 * different names for the same idea, and nothing saying which are meant to be
 * offered outward. A capability is the same intent restated so that a caller
 * which has never heard of the domain can still find it, read what it does,
 * and invoke it — the agent being the first such caller, and unlikely to be
 * the last.
 *
 * Registered at runtime by whoever owns the intent (ADR 033). Nothing
 * enumerates them centrally, so a domain that is not installed contributes
 * nothing rather than leaving a hole in a list somewhere else.
 */
export interface Capability {
  /** Stable identifier, conventionally `domain.intent`. */
  readonly id: string
  /** What invoking it does, in one line. */
  readonly summary: string
  /** Inputs it accepts, in the order a caller would think of them. */
  readonly inputs: readonly CapabilityInput[]
  /**
   * True when invoking it changes something.
   *
   * A caller deciding what it may do unattended needs to tell reading from
   * writing, and the owner of the intent is the only one who knows.
   */
  readonly mutates?: boolean

  /**
   * Performs the intent.
   *
   * @param input - Values keyed by {@link CapabilityInput.name}.
   * @returns Whatever the intent produces.
   */
  invoke(input: Readonly<Record<string, unknown>>): Promise<unknown>
}

/**
 * Something that happened to a container.
 *
 * Past tense, like every other announcement in the product (ADR 027). The
 * container publishes these on its own observable rather than the event bus,
 * because the bus is built *from* the container and cannot exist before it.
 */
export type ContainerEvent =
  | { readonly kind: 'bound'; readonly token: string }
  | { readonly kind: 'capability-registered'; readonly capability: string }
  | { readonly kind: 'provider-registered'; readonly provider: string }
  | { readonly kind: 'provider-booted'; readonly provider: string }
  | { readonly kind: 'booted'; readonly providers: readonly string[] }

/**
 * Reads a capability input that has to be text.
 *
 * A capability is invoked by callers with no types — a model, a script, an
 * HTTP request — so every input arrives as `unknown` and is narrowed at the
 * boundary rather than trusted.
 *
 * @param value - Value supplied by the caller.
 * @returns The value as text, empty when it was absent.
 */
export function asText(value: unknown): string {
  return typeof value === 'string' ? value : (value ?? '').toString()
}

/**
 * Reads a capability input that has to be a whole number.
 *
 * @param value - Value supplied by the caller.
 * @param fallback - Used when the value is absent or not a number.
 * @returns The value as a number.
 */
export function asNumber(value: unknown, fallback = 0): number {
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

/**
 * Reads a capability input that has to be a flag.
 *
 * @param value - Value supplied by the caller.
 * @returns True when the value reads as true.
 */
export function asFlag(value: unknown): boolean {
  return value === true || value === 'true'
}
