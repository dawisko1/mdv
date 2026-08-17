/**
 * Agent drivers.
 *
 * The transport half of the agent domain, in a package because the desktop and
 * the browser want the same ones: an endpoint speaking the OpenAI dialect
 * covers OpenAI, LM Studio, Ollama and most self-hosted servers, and a local
 * model covers WebLLM and anything embedded in the process.
 *
 * Nothing here is referenced above the composition root — a host binds one over
 * `AgentTokens.Driver` and the domain never learns which (ADR 024).
 *
 * @packageDocumentation
 */
export { OpenAiStyleDriver, type OpenAiStyleOptions, type Fetch } from './openai-style-driver'
export { LocalModelDriver, type LocalModel, type LocalModelOptions } from './local-model-driver'
