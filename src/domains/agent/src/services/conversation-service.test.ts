import { ServiceContainer } from '@xmled/ioc'
import type { AgentDriver, AgentRequest } from '../contracts'
import { NoAgentDriverError, type AgentPolicy, type AgentReply, type Message } from '../model'
import { ConversationService } from './conversation-service'
import { SkillCatalogue } from './skill-catalogue'

const POLICY: AgentPolicy = { autonomy: 'read-write', maxRounds: 3 }

/** A driver that replays a scripted set of replies. */
function scripted(replies: readonly AgentReply[]): AgentDriver & { seen: AgentRequest[] } {
  const seen: AgentRequest[] = []
  let turn = 0
  return {
    name: 'scripted',
    seen,
    available: async () => true,
    respond: async (request: AgentRequest) => {
      seen.push(request)
      return replies[turn++] ?? { text: 'done', calls: [] }
    },
  }
}

/** A container offering one intent that echoes what it was given. */
function container(): ServiceContainer {
  const built = new ServiceContainer()
  built.capability({
    id: 'storage.read',
    summary: 'Reads a file.',
    inputs: [{ name: 'path', summary: 'Where', type: 'string', required: true }],
    invoke: async (input) => `contents of ${String(input.path)}`,
  })
  return built
}

function service(driver: AgentDriver | null): ConversationService {
  return new ConversationService(new SkillCatalogue(container()), driver)
}

const ASKED: readonly Message[] = [{ from: 'user', text: 'what is in the guide?' }]

describe('taking a turn', () => {
  it('adds what the agent said', async () => {
    const conversation = await service(scripted([{ text: 'hello', calls: [] }])).advance(ASKED)

    expect(conversation.map((message) => message.text)).toEqual(['what is in the guide?', 'hello'])
  })

  it('uses the skills the agent asked for and puts the results back', async () => {
    const driver = scripted([
      { text: '', calls: [{ skill: 'storage.read', input: { path: '/w/guide.xml' } }] },
      { text: 'it says hello', calls: [] },
    ])

    const conversation = await service(driver).advance(ASKED, POLICY)

    expect(conversation.map((message) => message.from)).toEqual(['user', 'agent', 'skill', 'agent'])
    expect(conversation[2]?.text).toContain('contents of /w/guide.xml')
    expect(conversation[3]?.text).toBe('it says hello')
  })

  it('shows the agent the result before asking it again', async () => {
    const driver = scripted([
      { text: '', calls: [{ skill: 'storage.read', input: { path: '/w/guide.xml' } }] },
      { text: 'done', calls: [] },
    ])

    await service(driver).advance(ASKED, POLICY)

    expect(driver.seen[1]?.history.some((message) => message.from === 'skill')).toBe(true)
  })

  it('tells the agent what it may use', async () => {
    const driver = scripted([{ text: 'hello', calls: [] }])

    await service(driver).advance(ASKED, POLICY)

    expect(driver.seen[0]?.skills.map((skill) => skill.id)).toEqual(['storage.read'])
  })

  it('records a refused skill as a result rather than stopping', async () => {
    const driver = scripted([
      { text: '', calls: [{ skill: 'nothing.real', input: {} }] },
      { text: 'never mind', calls: [] },
    ])

    const conversation = await service(driver).advance(ASKED, POLICY)

    expect(conversation[2]?.text).toContain('failed')
    expect(conversation[3]?.text).toBe('never mind')
  })

  it('stops after the round limit rather than looping', async () => {
    // A model that keeps asking for skills is the normal failure, not an
    // exotic one, so the limit is part of the rule rather than a safety net.
    const driver = scripted(
      Array.from({ length: 10 }, () => ({
        text: '',
        calls: [{ skill: 'storage.read', input: { path: '/w/guide.xml' } }],
      })),
    )

    const conversation = await service(driver).advance(ASKED, POLICY)

    expect(conversation[conversation.length - 1]?.text).toContain('too many steps')
    expect(driver.seen).toHaveLength(POLICY.maxRounds)
  })
})

describe('an application with no model configured', () => {
  it('reports that a conversation cannot happen', async () => {
    expect(await service(null).available()).toBe(false)
  })

  it('refuses plainly rather than failing obscurely', async () => {
    await expect(service(null).advance(ASKED)).rejects.toBeInstanceOf(NoAgentDriverError)
  })
})
