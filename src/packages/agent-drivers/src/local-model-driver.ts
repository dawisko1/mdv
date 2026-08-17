import type { AgentDriver, AgentReply, AgentRequest } from '@xmled/agent/abstractions'

/**
 * A model running inside the process, with no server in front of it.
 *
 * Declared rather than imported so this package depends on no engine: a host
 * using WebLLM, `node-llama-cpp`, or anything else adapts it to these two
 * methods and binds the result.
 */
export interface LocalModel {
  /** True once weights are loaded and the model can answer. */
  ready(): Promise<boolean>

  /**
   * Answers a prompt.
   *
   * @param prompt - The whole conversation, already rendered to text.
   * @returns What the model produced.
   */
  complete(prompt: string): Promise<string>
}

/**
 * Settings of an in-process model.
 */
export interface LocalModelOptions {
  /** Name reported in diagnostics. */
  readonly name?: string
}

/**
 * A model with no HTTP between it and the product.
 *
 * The other driver speaks a wire dialect; this one speaks to something already
 * in memory, which is what a browser running WebLLM or a desktop embedding a
 * runtime has. It asks for plain text rather than tool calls, because a small
 * local model is usually better at answering than at choosing a tool — so it
 * reports no skill calls and the conversation stays a conversation.
 */
export class LocalModelDriver implements AgentDriver {
  /** {@inheritDoc @xmled/agent#AgentDriver.name} */
  public readonly name: string

  /**
   * Creates the driver.
   *
   * @param model - The loaded model.
   * @param options - Diagnostic name.
   */
  public constructor(
    private readonly model: LocalModel,
    options: LocalModelOptions = {},
  ) {
    this.name = options.name ?? 'local-model'
  }

  /** {@inheritDoc @xmled/agent#AgentDriver.available} */
  public async available(): Promise<boolean> {
    try {
      return await this.model.ready()
    } catch {
      // Weights that have not downloaded are an ordinary state.
      return false
    }
  }

  /** {@inheritDoc @xmled/agent#AgentDriver.respond} */
  public async respond(request: AgentRequest): Promise<AgentReply> {
    return { text: await this.model.complete(render(request)), calls: [] }
  }
}

/** Renders a conversation as the plain text a completion model expects. */
function render(request: AgentRequest): string {
  const lines = request.history.map((message) =>
    message.from === 'skill'
      ? `Result of ${message.skill ?? 'a skill'}: ${message.text}`
      : `${message.from === 'agent' ? 'Assistant' : 'User'}: ${message.text}`,
  )
  return [...lines, 'Assistant:'].join('\n')
}
