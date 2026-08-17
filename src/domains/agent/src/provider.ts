import type { Container, MutableContainer, ServiceProvider } from '@xmled/ioc'
import type { AgentDriver } from './contracts'
import { AgentFacade } from './facade/agent-facade'
import { ConversationService } from './services/conversation-service'
import { SkillCatalogue } from './services/skill-catalogue'
import { AgentTokens } from './tokens'

/**
 * Registers the agent domain in the container.
 *
 * The driver is deliberately left unbound: an application without a model
 * configured is a normal application, and the facade reports that rather than
 * failing. A host binds {@link AgentTokens.Driver} — an OpenAI-style endpoint,
 * a local server, a model in the page — and nothing above it changes (ADR 024).
 *
 * The catalogue is built from the container itself, which is the whole point:
 * the agent reaches the product through the capabilities each domain registered
 * for itself, so installing a domain gives the agent its intents and removing
 * one takes them away, with nothing edited here (ADR 033).
 */
export class AgentServiceProvider implements ServiceProvider {
  /** {@inheritDoc @xmled/ioc#ServiceProvider.name} */
  public readonly name = 'agent'

  /** {@inheritDoc @xmled/ioc#ServiceProvider.register} */
  public register(container: MutableContainer): void {
    container.singleton(AgentTokens.Facade, (c) => {
      const skills = new SkillCatalogue(c)
      return new AgentFacade(new ConversationService(skills, driverOf(c)), skills)
    })
  }
}

/**
 * Reads the bound driver, or `null` when the host configured none.
 *
 * @param container - Container the host bound its driver in.
 * @returns The driver, or `null`.
 */
function driverOf(container: Container): AgentDriver | null {
  return container.has(AgentTokens.Driver) ? container.resolve(AgentTokens.Driver) : null
}
