import type { AgentReply, Message, Skill } from '../model'

/**
 * What the agent is asked to think about.
 */
export interface AgentRequest {
  /** The conversation so far, oldest first. */
  readonly history: readonly Message[]
  /** Skills the agent is allowed to use this turn. */
  readonly skills: readonly Skill[]
}

/**
 * Whatever actually does the thinking.
 *
 * The one boundary between this domain and a model. An OpenAI-style endpoint, a
 * local LM Studio server, a model compiled into the page — all of them answer
 * the same question, so none of them appears anywhere above this contract. A
 * host binds the driver its platform can support, exactly as it binds a storage
 * driver (ADR 024).
 */
export interface AgentDriver {
  /** Diagnostic name of the driver, such as `openai`. */
  readonly name: string

  /**
   * Reports whether the driver can currently be used.
   *
   * A model that is not downloaded, a server that is not running and a missing
   * key are all ordinary states, and the workbench would rather show that than
   * offer a conversation that cannot happen.
   *
   * @returns True when a request would reach a model.
   */
  available(): Promise<boolean>

  /**
   * Continues a conversation.
   *
   * @param request - History and the skills on offer.
   * @returns What to say, and what to use before saying it.
   */
  respond(request: AgentRequest): Promise<AgentReply>
}

/**
 * Where a conversation is kept.
 *
 * Separate from the driver because a conversation outlives any one model: a
 * user may switch drivers mid-session, and the history is theirs rather than
 * the model's.
 */
export interface ConversationRepository {
  /**
   * Reads the conversation.
   *
   * @param id - Identifier of the conversation.
   * @returns The messages, oldest first.
   */
  load(id: string): Promise<readonly Message[]>

  /**
   * Stores the conversation.
   *
   * @param id - Identifier of the conversation.
   * @param messages - Messages to keep.
   */
  save(id: string, messages: readonly Message[]): Promise<void>
}
