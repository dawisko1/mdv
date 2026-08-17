/**
 * Agent domain.
 *
 * Conversations that reach the rest of the product through its capabilities
 * rather than through its classes: the agent knows skills, the container knows
 * what registered them, and no tool is named here (ADR 033).
 *
 * @packageDocumentation
 */
export * from './abstractions'
export * from './provider'

export { AgentFacade } from './facade/agent-facade'
export { ConversationService } from './services/conversation-service'
export { SkillCatalogue } from './services/skill-catalogue'
