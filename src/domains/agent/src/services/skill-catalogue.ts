import type { Capability, Container } from '@xmled/ioc'
import type { AgentPolicy, Skill, SkillCall, SkillResult } from '../model'
import { permits } from '../model'

/**
 * Turns what the container offers into what the agent may use.
 *
 * The container publishes capabilities because a domain registered them; this
 * decides which of those an agent is shown and is allowed to invoke. Keeping
 * the two apart is what lets a policy tighten without a domain changing, and a
 * domain change reach the agent without the agent being edited (ADR 033).
 *
 * It reads the container rather than holding a list, so a capability added
 * after the conversation began is simply there the next time the agent looks.
 */
export class SkillCatalogue {
  /**
   * Creates the catalogue.
   *
   * @param container - Container the capabilities are registered in.
   */
  public constructor(private readonly container: Container) {}

  /**
   * Lists the skills a conversation may use.
   *
   * @param policy - Settings governing the conversation.
   * @returns The skills on offer, in identifier order.
   */
  public offered(policy: AgentPolicy): readonly Skill[] {
    return this.all()
      .filter((skill) => permits(policy, skill))
      .sort((left, right) => left.id.localeCompare(right.id))
  }

  /**
   * Uses one skill.
   *
   * @param policy - Settings governing the conversation.
   * @param call - Skill the agent asked for, and what to pass it.
   * @returns What it produced, or why it did not run.
   */
  public async use(policy: AgentPolicy, call: SkillCall): Promise<SkillResult> {
    const skill = this.all().find((candidate) => candidate.id === call.skill)
    if (!skill) {
      return { skill: call.skill, ok: false, value: `No skill named ${call.skill}` }
    }
    if (!permits(policy, skill)) {
      // Checked again at the point of use, not only when the list was built: a
      // model may ask for anything, including something it was never offered.
      return { skill: call.skill, ok: false, value: `${call.skill} is not permitted here` }
    }
    const capability = this.capabilityFor(call.skill)
    if (!capability) {
      return { skill: call.skill, ok: false, value: `${call.skill} is no longer available` }
    }
    try {
      return { skill: call.skill, ok: true, value: await capability.invoke(call.input) }
    } catch (failure) {
      // A skill that fails is something the agent should read and react to,
      // not something that ends the conversation.
      return {
        skill: call.skill,
        ok: false,
        value: failure instanceof Error ? failure.message : String(failure),
      }
    }
  }

  /** Every capability the container currently offers, as a skill. */
  private all(): readonly Skill[] {
    return this.container.capabilities().map(toSkill)
  }

  /** Finds the capability behind a skill, which may have gone away. */
  private capabilityFor(id: string): Capability | undefined {
    return this.container.capabilities().find((capability) => capability.id === id)
  }
}

/** Restates a capability in the vocabulary the agent is given. */
function toSkill(capability: Capability): Skill {
  return {
    id: capability.id,
    summary: capability.summary,
    mutates: capability.mutates === true,
    inputs: capability.inputs.map((input) => ({
      name: input.name,
      summary: input.summary,
      type: input.type,
      required: input.required === true,
    })),
  }
}
