/**
 * Stable surface of the tasks package.
 *
 * The facts about running work, the handle work reports through, and the tokens
 * to resolve the centre by. The centre appears as a **type**: the container owns
 * exactly one, and a consumer that built its own would report progress into a
 * centre nothing renders — a bug that looks like silence rather than like a
 * failure (ADR 023).
 *
 * @packageDocumentation
 */
export * from './model'
export * from './tokens'

export type { TaskCentre } from './task-centre'
export { TASK_LINGER_MS } from './task-centre'
