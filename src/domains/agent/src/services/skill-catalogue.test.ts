import { ServiceContainer } from '@xmled/ioc'
import type { AgentPolicy } from '../model'
import { SkillCatalogue } from './skill-catalogue'

const READ_ONLY: AgentPolicy = { autonomy: 'read-only', maxRounds: 4 }
const READ_WRITE: AgentPolicy = { autonomy: 'read-write', maxRounds: 4 }
const NOTHING: AgentPolicy = { autonomy: 'read-none', maxRounds: 4 }

/** A container offering one reading intent and one writing one. */
function container(): ServiceContainer {
  const built = new ServiceContainer()
  built.capability({
    id: 'storage.read',
    summary: 'Reads a file.',
    inputs: [{ name: 'path', summary: 'Where', type: 'string', required: true }],
    invoke: async (input) => `contents of ${String(input.path)}`,
  })
  built.capability({
    id: 'storage.write',
    summary: 'Writes a file.',
    mutates: true,
    inputs: [{ name: 'path', summary: 'Where', type: 'string', required: true }],
    invoke: async () => 'written',
  })
  return built
}

describe('what the agent is offered', () => {
  it('offers every capability the container holds', () => {
    const skills = new SkillCatalogue(container()).offered(READ_WRITE)

    // Nothing is listed here: installing a domain gives the agent its intents,
    // and removing one takes them away (ADR 033).
    expect(skills.map((skill) => skill.id)).toEqual(['storage.read', 'storage.write'])
  })

  it('withholds anything that changes the workspace under a reading policy', () => {
    const skills = new SkillCatalogue(container()).offered(READ_ONLY)

    expect(skills.map((skill) => skill.id)).toEqual(['storage.read'])
  })

  it('offers nothing at all when the agent may only answer', () => {
    expect(new SkillCatalogue(container()).offered(NOTHING)).toEqual([])
  })

  it('carries the description a domain wrote, so a reader needs no context', () => {
    const [read] = new SkillCatalogue(container()).offered(READ_ONLY)

    expect(read).toMatchObject({
      summary: 'Reads a file.',
      mutates: false,
      inputs: [{ name: 'path', type: 'string', required: true }],
    })
  })

  it('sees a capability registered after it was built', () => {
    const built = container()
    const catalogue = new SkillCatalogue(built)

    built.capability({ id: 'later.thing', summary: 'Later.', inputs: [], invoke: async () => null })

    expect(catalogue.offered(READ_ONLY).map((skill) => skill.id)).toContain('later.thing')
  })
})

describe('using a skill', () => {
  it('runs it and hands back what it produced', async () => {
    const result = await new SkillCatalogue(container()).use(READ_ONLY, {
      skill: 'storage.read',
      input: { path: '/w/guide.xml' },
    })

    expect(result).toEqual({
      skill: 'storage.read',
      ok: true,
      value: 'contents of /w/guide.xml',
    })
  })

  it('refuses one the policy does not permit', async () => {
    // Checked at the point of use, not only when the list was built: a model
    // may ask for anything, including something it was never offered.
    const result = await new SkillCatalogue(container()).use(READ_ONLY, {
      skill: 'storage.write',
      input: {},
    })

    expect(result.ok).toBe(false)
    expect(String(result.value)).toContain('not permitted')
  })

  it('refuses one that does not exist', async () => {
    const result = await new SkillCatalogue(container()).use(READ_WRITE, {
      skill: 'invented.thing',
      input: {},
    })

    expect(result.ok).toBe(false)
    expect(String(result.value)).toContain('No skill named')
  })

  it('reports a failure rather than ending the conversation', async () => {
    const built = new ServiceContainer()
    built.capability({
      id: 'storage.read',
      summary: 'Reads a file.',
      inputs: [],
      invoke: async () => {
        throw new Error('no such file')
      },
    })

    const result = await new SkillCatalogue(built).use(READ_ONLY, {
      skill: 'storage.read',
      input: {},
    })

    expect(result).toEqual({ skill: 'storage.read', ok: false, value: 'no such file' })
  })
})
