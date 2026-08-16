import type { LogContext } from '../model'

/**
 * How far and how much of a value to keep.
 */
export interface DescribeLimits {
  /** How deep to walk before giving up. */
  readonly depth?: number
  /** How many entries of an array or object to keep. */
  readonly entries?: number
  /** How many characters of a string to keep. */
  readonly characters?: number
}

const DEFAULTS: Required<DescribeLimits> = { depth: 4, entries: 50, characters: 2000 }

/**
 * Reduces any value to something safe to serialise.
 *
 * A log line exists to be read, and `[object Object]` is the opposite of read:
 * it is what a console prints when it is handed something it will not walk,
 * and what an Electron renderer forwards to the terminal for every object.
 * This turns anything — a class instance, a `Map`, a value that refers to
 * itself, a `BigInt` that `JSON.stringify` refuses outright — into plain data.
 *
 * @param value - Value to describe.
 * @param limits - Depth, breadth and length to stop at.
 * @returns A JSON-safe description.
 */
export function describe(value: unknown, limits: DescribeLimits = {}): unknown {
  return walk(value, { ...DEFAULTS, ...limits }, new WeakSet(), 0)
}

/**
 * Describes every field of a log context.
 *
 * @param context - Structured payload of a record.
 * @param limits - Depth, breadth and length to stop at.
 * @returns The payload with every value made safe.
 */
export function describeContext(context: LogContext, limits: DescribeLimits = {}): LogContext {
  const described: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(context)) {
    described[key] = describe(value, limits)
  }
  return described
}

/**
 * Renders a value on one line, for a console headline.
 *
 * Deliberately not JSON: this is read by a person scanning a terminal, so it
 * favours `key=value` over quotes and braces.
 *
 * @param value - Value to render, usually a described context.
 * @returns A single-line rendering, empty when there is nothing to say.
 */
export function render(value: unknown): string {
  const described = describe(value)
  if (described === undefined || described === null) {
    return ''
  }
  if (typeof described === 'object' && !Array.isArray(described)) {
    return Object.entries(described as Record<string, unknown>)
      .map(([key, entry]) => `${key}=${renderScalar(entry)}`)
      .join(' ')
  }
  return renderScalar(described)
}

/** Renders one described value inline. */
function renderScalar(value: unknown): string {
  if (typeof value === 'string') {
    return value.includes(' ') ? `"${value}"` : value
  }
  if (value === null || value === undefined || typeof value !== 'object') {
    return String(value)
  }
  return JSON.stringify(value) ?? String(value)
}

/** Walks a value, replacing whatever cannot be serialised. */
function walk(
  value: unknown,
  limits: Required<DescribeLimits>,
  seen: WeakSet<object>,
  depth: number,
): unknown {
  if (value === null || value === undefined) {
    return value
  }
  const primitive = describePrimitive(value, limits)
  if (primitive !== NOT_PRIMITIVE) {
    return primitive
  }
  if (depth >= limits.depth) {
    return '[Truncated]'
  }
  const object = value as object
  if (seen.has(object)) {
    // A value that refers to itself is common — a DOM node, a React fibre, an
    // error with a cause chain — and fatal to a naive serialiser.
    return '[Circular]'
  }
  seen.add(object)
  const walked = describeObject(object, limits, seen, depth)
  seen.delete(object)
  return walked
}

/** Sentinel meaning "this was not a primitive". */
const NOT_PRIMITIVE = Symbol('not-primitive')

/** Describes the values that never need walking. */
function describePrimitive(value: unknown, limits: Required<DescribeLimits>): unknown {
  switch (typeof value) {
    case 'string':
      return value.length > limits.characters
        ? `${value.slice(0, limits.characters)}… (${value.length} chars)`
        : value
    case 'number':
      return Number.isFinite(value) ? value : String(value)
    case 'boolean':
      return value
    case 'bigint':
      return `${value.toString()}n`
    case 'symbol':
      return value.toString()
    case 'function':
      return `[Function ${value.name || 'anonymous'}]`
    default:
      return NOT_PRIMITIVE
  }
}

/** Describes the object shapes worth keeping the identity of. */
function describeObject(
  value: object,
  limits: Required<DescribeLimits>,
  seen: WeakSet<object>,
  depth: number,
): unknown {
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(value.stack ? { stack: value.stack } : {}),
      ...describeOwnFields(value, limits, seen, depth),
    }
  }
  if (value instanceof Date) {
    return value.toISOString()
  }
  if (value instanceof RegExp) {
    return value.toString()
  }
  if (value instanceof Map) {
    return describeEntries([...value.entries()], limits, seen, depth)
  }
  if (value instanceof Set) {
    return walkList([...value], limits, seen, depth)
  }
  if (Array.isArray(value)) {
    return walkList(value, limits, seen, depth)
  }
  const plain = describeOwnFields(value, limits, seen, depth)
  const type = constructorNameOf(value)
  // A class instance keeps its name: "which kind of thing was this" is usually
  // the question being asked of the log line.
  return type ? { type, ...plain } : plain
}

/** Walks the enumerable own fields of an object. */
function describeOwnFields(
  value: object,
  limits: Required<DescribeLimits>,
  seen: WeakSet<object>,
  depth: number,
): Record<string, unknown> {
  const fields: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value).slice(0, limits.entries)) {
    fields[key] = walk(entry, limits, seen, depth + 1)
  }
  return fields
}

/** Walks a list, keeping its length when it is trimmed. */
function walkList(
  values: readonly unknown[],
  limits: Required<DescribeLimits>,
  seen: WeakSet<object>,
  depth: number,
): unknown[] {
  const kept = values.slice(0, limits.entries).map((entry) => walk(entry, limits, seen, depth + 1))
  return values.length > limits.entries
    ? [...kept, `… ${values.length - limits.entries} more`]
    : kept
}

/** Walks map entries into a plain object, stringifying the keys. */
function describeEntries(
  entries: readonly [unknown, unknown][],
  limits: Required<DescribeLimits>,
  seen: WeakSet<object>,
  depth: number,
): Record<string, unknown> {
  const described: Record<string, unknown> = {}
  for (const [key, entry] of entries.slice(0, limits.entries)) {
    described[String(key)] = walk(entry, limits, seen, depth + 1)
  }
  return described
}

/** Reads the constructor name, ignoring plain objects and null prototypes. */
function constructorNameOf(value: object): string | null {
  const name = (value as { constructor?: { name?: string } }).constructor?.name
  return name && name !== 'Object' ? name : null
}
