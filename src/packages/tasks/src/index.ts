/**
 * Tasks.
 *
 * Work that takes long enough that the user deserves to be told it is
 * happening. The package holds the facts — what is running, how far it has got,
 * whether it can be stopped — and never the picture of them: a status bar, a
 * progress strip and a list are all edges, and each host draws its own.
 *
 * Nothing here runs anything. The work is a function its owner supplies, so a
 * caller keeps the promise it would have had anyway and the centre adds only
 * somewhere to publish and a way to ask it to stop (ADR 027).
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: `abstractions` exports this name as a type.
export { TaskCentre, timeoutYielding } from './task-centre'
export * from './provider'
