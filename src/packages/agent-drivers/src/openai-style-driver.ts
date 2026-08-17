import type { AgentDriver, AgentReply, AgentRequest, Skill } from '@xmled/agent/abstractions'

/**
 * What the driver needs from a fetch implementation.
 *
 * Declared rather than imported so the package depends on no host: a browser
 * passes `window.fetch`, a Node host passes its own, a test passes a function.
 */
export type Fetch = (url: string, init: RequestInit) => Promise<Response>

/**
 * Settings of an OpenAI-style endpoint.
 */
export interface OpenAiStyleOptions {
  /** Base URL of the API, without a trailing slash. */
  readonly baseUrl: string
  /** Model to ask for. */
  readonly model: string
  /** Reads the key at call time, so rotating one needs no rebuild. */
  readonly apiKey?: () => string | null
  /** Name reported in diagnostics. */
  readonly name?: string
  /** Fetch used for every call, defaulted to the platform's. */
  readonly fetch?: Fetch
}

/** Shape of the answer these endpoints return. */
interface ChatCompletion {
  readonly choices?: readonly {
    readonly message?: {
      readonly content?: string | null
      readonly tool_calls?: readonly {
        readonly function?: { readonly name?: string; readonly arguments?: string }
      }[]
    }
  }[]
}

/**
 * Any endpoint speaking the OpenAI chat-completions dialect.
 *
 * That covers OpenAI itself, LM Studio, Ollama's compatibility layer, vLLM and
 * most things that host a model behind HTTP — which is why the driver is named
 * for the dialect rather than for a vendor. Point it at a different base URL
 * and it is a different provider, with nothing above it changing (ADR 024).
 */
export class OpenAiStyleDriver implements AgentDriver {
  /** {@inheritDoc @xmled/agent#AgentDriver.name} */
  public readonly name: string

  private readonly call: Fetch

  /**
   * Creates the driver.
   *
   * @param options - Endpoint, model, and how to authenticate.
   */
  public constructor(private readonly options: OpenAiStyleOptions) {
    this.name = options.name ?? 'openai-style'
    this.call = options.fetch ?? ((url, init) => globalThis.fetch(url, init))
  }

  /** {@inheritDoc @xmled/agent#AgentDriver.available} */
  public async available(): Promise<boolean> {
    try {
      const response = await this.call(`${this.options.baseUrl}/models`, {
        method: 'GET',
        headers: this.headers(),
      })
      return response.ok
    } catch {
      // Unreachable is an ordinary state for a local server that is not
      // running, not a failure worth propagating.
      return false
    }
  }

  /** {@inheritDoc @xmled/agent#AgentDriver.respond} */
  public async respond(request: AgentRequest): Promise<AgentReply> {
    const response = await this.call(`${this.options.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: this.headers(),
      body: JSON.stringify({
        model: this.options.model,
        messages: request.history.map(toChatMessage),
        ...(request.skills.length > 0 ? { tools: request.skills.map(toTool) } : {}),
      }),
    })
    if (!response.ok) {
      throw new Error(`${this.name} answered ${response.status}`)
    }
    return toReply((await response.json()) as ChatCompletion)
  }

  /** Headers every call carries. */
  private headers(): Record<string, string> {
    const key = this.options.apiKey?.()
    return {
      'Content-Type': 'application/json',
      ...(key ? { Authorization: `Bearer ${key}` } : {}),
    }
  }
}

/** Maps one message of the conversation onto the dialect's shape. */
function toChatMessage(message: {
  from: string
  text: string
  skill?: string
}): Record<string, unknown> {
  if (message.from === 'skill') {
    return { role: 'tool', name: message.skill ?? 'skill', content: message.text }
  }
  return { role: message.from === 'agent' ? 'assistant' : 'user', content: message.text }
}

/** Describes one skill the way these endpoints expect a tool to be described. */
function toTool(skill: Skill): Record<string, unknown> {
  return {
    type: 'function',
    function: {
      name: skill.id,
      description: skill.summary,
      parameters: {
        type: 'object',
        properties: Object.fromEntries(
          skill.inputs.map((input) => [
            input.name,
            { type: input.type, description: input.summary },
          ]),
        ),
        required: skill.inputs.filter((input) => input.required).map((input) => input.name),
      },
    },
  }
}

/** Reads the answer, tolerating an endpoint that omits half of it. */
function toReply(completion: ChatCompletion): AgentReply {
  const message = completion.choices?.[0]?.message
  return {
    text: message?.content ?? '',
    calls: (message?.tool_calls ?? []).flatMap((call) => {
      const skill = call.function?.name
      return skill ? [{ skill, input: parseArguments(call.function?.arguments) }] : []
    }),
  }
}

/** Reads the arguments, which arrive as text and may not be valid JSON. */
function parseArguments(encoded: string | undefined): Readonly<Record<string, unknown>> {
  if (!encoded) {
    return {}
  }
  try {
    const parsed: unknown = JSON.parse(encoded)
    return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {}
  } catch {
    // A model producing malformed arguments is a normal failure; the skill will
    // refuse them and the agent will read why.
    return {}
  }
}
