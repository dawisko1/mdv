/**
 * Value objects of the agent domain.
 *
 * @packageDocumentation
 */

/**
 * Who said something.
 */
export type Speaker = 'user' | 'agent' | 'skill'

/**
 * One thing said in a conversation.
 */
export interface Message {
  /** Who said it. */
  readonly from: Speaker
  /** What was said. */
  readonly text: string
  /**
   * Skill this message reports the result of.
   *
   * Present only on a `skill` message, which is how a conversation records
   * that something was actually done rather than merely described.
   */
  readonly skill?: string
}

/**
 * Something the agent may ask the product to do.
 *
 * The same intent a {@link @xmled/ioc#Capability} describes, restated in the
 * vocabulary a model is given. Kept separate from the capability itself so the
 * agent can withhold, rename or re-describe one without the domain that owns
 * it knowing — an agent's view of the product is a policy decision, not a fact
 * about the product.
 */
export interface Skill {
  /** Identifier of the capability behind it. */
  readonly id: string
  /** What using it does, written for a reader with no context. */
  readonly summary: string
  /** Inputs it takes. */
  readonly inputs: readonly SkillInput[]
  /** True when using it changes the workspace. */
  readonly mutates: boolean
}

/**
 * One input a skill accepts.
 */
export interface SkillInput {
  /** Name the value is passed under. */
  readonly name: string
  /** What the value means. */
  readonly summary: string
  /** Shape expected. */
  readonly type: 'string' | 'number' | 'boolean' | 'object'
  /** True when the skill cannot run without it. */
  readonly required: boolean
}

/**
 * A request to use one skill.
 */
export interface SkillCall {
  /** Skill to use. */
  readonly skill: string
  /** Values keyed by {@link SkillInput.name}. */
  readonly input: Readonly<Record<string, unknown>>
}

/**
 * What came back from using a skill.
 */
export interface SkillResult {
  /** Skill that was used. */
  readonly skill: string
  /** True when it ran. */
  readonly ok: boolean
  /** What it produced, or the reason it did not run. */
  readonly value: unknown
}

/**
 * What the agent produced in one turn.
 */
export interface AgentReply {
  /** What to show the user, which may be empty while skills are running. */
  readonly text: string
  /** Skills the agent wants used before it continues. */
  readonly calls: readonly SkillCall[]
}

/**
 * How far the agent may go without being asked again.
 */
export type Autonomy =
  /** Answers, and uses nothing. */
  | 'read-none'
  /** May use skills that only read. */
  | 'read-only'
  /** May use any skill, including ones that change the workspace. */
  | 'read-write'

/**
 * Settings governing one conversation.
 */
export interface AgentPolicy {
  /** How far the agent may go unattended. */
  readonly autonomy: Autonomy
  /** Largest number of skill rounds before the agent must answer. */
  readonly maxRounds: number
}

/** What a conversation does before anyone has chosen otherwise. */
export const defaultAgentPolicy: AgentPolicy = { autonomy: 'read-only', maxRounds: 4 }

/**
 * Raised when no driver is bound and the agent is asked to think.
 *
 * A refusal rather than a crash: an application may ship without a model
 * configured, and saying so plainly is the honest answer.
 */
export class NoAgentDriverError extends Error {
  /** Creates the error. */
  public constructor() {
    super('No agent driver is configured for this application')
    this.name = 'NoAgentDriverError'
  }
}

/**
 * Reports whether a policy permits a skill.
 *
 * @param policy - Settings of the conversation.
 * @param skill - Skill the agent asked for.
 * @returns True when the skill may be used.
 */
export function permits(policy: AgentPolicy, skill: Skill): boolean {
  if (policy.autonomy === 'read-none') {
    return false
  }
  return policy.autonomy === 'read-write' || !skill.mutates
}
