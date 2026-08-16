/**
 * Stable surface of the observability package.
 *
 * Records, severities, contracts, tokens, and the serializer — everything a
 * component needs in order to be observed. The instrument itself appears as a
 * **type**, because the container owns one and a second logger would write
 * with a different scope, a different trace, and a different threshold.
 *
 * The drivers are deliberately absent. Binding one is a host's job and always
 * has been (ADR 019), so an app reaches for the full entry point on purpose;
 * a domain or a view never should.
 *
 * @packageDocumentation
 */
export * from './model'
export * from './contracts'
export * from './tokens'
export * from './serialization/describe'
// Pure formatting, and exactly what someone implementing a `ProfileSink`
// outside this package needs in order to write one.
export * from './profiling/trace-format'

export type { Logger, UnsafeOptions } from './facade/logger'
export type { Profiler } from './profiling/profiler'
