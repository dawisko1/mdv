/**
 * Observability.
 *
 * A semantic instrument, not a print statement: structured records with a
 * scope and a trace, a single failure boundary for unsafe work, and
 * measurement on the best clock the platform has.
 *
 * The package has no opinion on the mechanism. A {@link LogDriver} maps the
 * semantics onto a platform — a console, JSON on stdout, memory — and is bound
 * in the container, so no package, domain or app ever couples to one.
 *
 * @packageDocumentation
 */
export * from './abstractions'
// Named rather than starred: `abstractions` exports these names as types, and
// two star exports of one name resolve to neither at run time.
export { Logger } from './facade/logger'
export { Profiler } from './profiling/profiler'
export * from './drivers/console-log-driver'
export * from './drivers/json-log-driver'
export * from './drivers/memory-log-driver'
export * from './platform/time-source'
export * from './profiling/memory-profile-sink'
export * from './provider'
