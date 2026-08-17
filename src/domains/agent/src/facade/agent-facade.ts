import type { AgentPolicy, Message, Skill, SkillCall, SkillResult } from '../model'
import type { ConversationService } from '../services/conversation-service'
import type { SkillCatalogue } from '../services/skill-catalogue'

/**
 * Single entry point of the agent domain.
 *
 * The workbench asks this and nothing behind it: which model answers, what it
 * is allowed to touch, and how a skill reaches the rest of the product are all
 * decided inside.
 */
export class AgentFacade {
  /**
   * Creates the facade.
   *
   * @param conversation - Service running the turn loop.
   * @param skills - Catalogue of what the agent may use.
   */
  public constructor(
    private readonly conversation: ConversationService,
    private readonly skills: SkillCatalogue,
  ) {}

  /**
   * Reports whether a conversation could happen at all.
   *
   * @returns True when a driver is bound and reachable.
   */
  public available(): Promise<boolean> {
    return this.conversation.available()
  }

  /**
   * Lists what the agent may currently do.
   *
   * @param policy - Settings governing the conversation.
   * @returns The skills on offer.
   */
  public skillsFor(policy: AgentPolicy): readonly Skill[] {
    return this.skills.offered(policy)
  }

  /**
   * Takes one turn of a conversation.
   *
   * @param history - What has been said so far.
   * @param policy - How far the agent may go unattended.
   * @returns The conversation with everything this turn added to it.
   */
  public advance(history: readonly Message[], policy?: AgentPolicy): Promise<readonly Message[]> {
    return this.conversation.advance(history, policy)
  }

  /**
   * Uses one skill directly, without a model in the loop.
   *
   * The same path the agent takes, exposed because a person choosing an action
   * from a list is the simplest possible agent, and it should not need one.
   *
   * @param policy - Settings governing what is permitted.
   * @param call - Skill to use, and what to pass it.
   * @returns What it produced, or why it did not run.
   */
  public use(policy: AgentPolicy, call: SkillCall): Promise<SkillResult> {
    return this.skills.use(policy, call)
  }
}
