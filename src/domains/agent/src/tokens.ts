import { token } from '@xmled/ioc'
import type { AgentDriver, ConversationRepository } from './contracts'
import type { AgentFacade } from './facade/agent-facade'

/**
 * Abstractions the agent domain publishes to the container.
 */
export const AgentTokens = {
  /** Facade every consumer goes through. */
  Facade: token<AgentFacade>('agent.facade'),
  /**
   * Whatever does the thinking.
   *
   * Left unbound on purpose: an application without a model configured is a
   * normal application, and the facade says so rather than failing.
   */
  Driver: token<AgentDriver>('agent.driver'),
  /** Where conversations are kept, when a host keeps them. */
  Conversations: token<ConversationRepository>('agent.conversations'),
} as const
