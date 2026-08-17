/**
 * Stable surface of the agent domain.
 *
 * Value objects, the driver contract, and the tokens to resolve them by. The
 * facade is a type: the container hands you one (ADR 023).
 *
 * The driver contract lives here rather than behind the full entry point
 * because implementing it is the whole point — a package ships a driver, and it
 * must be able to say so without reaching into the domain.
 *
 * @packageDocumentation
 */
export * from './model'
export * from './contracts'
export * from './tokens'

export type { AgentFacade } from './facade/agent-facade'
