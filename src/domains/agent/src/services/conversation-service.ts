import type { AgentDriver } from '../contracts'
import {
  defaultAgentPolicy,
  NoAgentDriverError,
  type AgentPolicy,
  type Message,
  type SkillResult,
} from '../model'
import type { SkillCatalogue } from './skill-catalogue'

/**
 * Runs a conversation between a person, a model, and the product.
 *
 * The loop is the whole rule: the agent is asked what to do, whatever skills it
 * asked for are used, the results are put back into the conversation, and it is
 * asked again — until it has nothing left to ask for or the round limit is
 * reached. A bound limit rather than an open one because a model that keeps
 * asking is the normal failure, not an exotic one.
 */
export class ConversationService {
  /**
   * Creates the service.
   *
   * @param skills - Catalogue deciding what may be used.
   * @param driver - Whatever does the thinking, absent when none is bound.
   */
  public constructor(
    private readonly skills: SkillCatalogue,
    private readonly driver: AgentDriver | null,
  ) {}

  /**
   * Reports whether a conversation could happen at all.
   *
   * @returns True when a driver is bound and reachable.
   */
  public async available(): Promise<boolean> {
    return this.driver ? this.driver.available() : false
  }

  /**
   * Takes one turn of a conversation.
   *
   * @param history - What has been said so far.
   * @param policy - How far the agent may go unattended.
   * @returns The conversation with everything this turn added to it.
   * @throws NoAgentDriverError when no driver is bound.
   */
  public async advance(
    history: readonly Message[],
    policy: AgentPolicy = defaultAgentPolicy,
  ): Promise<readonly Message[]> {
    if (!this.driver) {
      throw new NoAgentDriverError()
    }
    let conversation = [...history]

    for (let round = 0; round < policy.maxRounds; round += 1) {
      const reply = await this.driver.respond({
        history: conversation,
        skills: this.skills.offered(policy),
      })
      conversation = [...conversation, { from: 'agent', text: reply.text }]
      if (reply.calls.length === 0) {
        return conversation
      }
      conversation = [...conversation, ...(await this.useAll(policy, reply))]
    }
    return [
      ...conversation,
      { from: 'agent', text: 'I stopped after too many steps without an answer.' },
    ]
  }

  /** Uses every skill one reply asked for, recording each result. */
  private async useAll(
    policy: AgentPolicy,
    reply: { readonly calls: readonly { skill: string; input: Record<string, unknown> }[] },
  ): Promise<Message[]> {
    const recorded: Message[] = []
    for (const call of reply.calls) {
      recorded.push(describe(await this.skills.use(policy, call)))
    }
    return recorded
  }
}

/** Puts a skill result back into the conversation as something said. */
function describe(result: SkillResult): Message {
  return {
    from: 'skill',
    skill: result.skill,
    text: result.ok ? JSON.stringify(result.value ?? null) : `failed: ${String(result.value)}`,
  }
}
