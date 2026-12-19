import { CoreTokens, ServiceContainer, installProviders } from '@mdv/ioc'
import { MemoryFileSystem } from '@mdv/fakes'
import { EditorServiceProvider, EditorTokens } from '@mdv/editor'
import type { EditorFacade } from '@mdv/editor'

async function editor(): Promise<EditorFacade> {
  const container = new ServiceContainer()
  container.value(CoreTokens.FileSystem, new MemoryFileSystem({}))
  await installProviders(container, [new EditorServiceProvider({ workspaceRoot: '/w' })])
  return container.resolve(EditorTokens.Facade)
}

describe('fixing everything that can be fixed', () => {
  it('corrects a misspelling', async () => {
    const facade = await editor()

    const outcome = facade.fixAll('doc', 'Read teh manual.')

    expect(outcome.content).toBe('Read the manual.')
    expect(outcome.applied).toHaveLength(1)
  })

  it('keeps the casing of the word it replaces', async () => {
    const facade = await editor()

    const outcome = facade.fixAll('doc', 'Teh manual is here.')

    expect(outcome.content).toBe('The manual is here.')
  })

  it('corrects several mistakes in one pass, latest offsets included', async () => {
    const facade = await editor()

    const outcome = facade.fixAll(
      'doc',
      'Teh guide is a excellent read. i recieved it yesterday.',
    )

    expect(outcome.content).toBe('The guide is an excellent read. I received it yesterday.')
    expect(outcome.applied).toHaveLength(4)
  })

  it('reports the fixes in document order', async () => {
    const facade = await editor()

    const outcome = facade.fixAll('doc', 'teh wich')

    expect(outcome.applied.map((fix) => fix.original)).toEqual(['teh', 'wich'])
  })

  it('leaves a document with nothing to fix untouched', async () => {
    const facade = await editor()
    const source = 'The manual is correct.'

    const outcome = facade.fixAll('doc', source)

    expect(outcome.content).toBe(source)
    expect(outcome.applied).toHaveLength(0)
  })

  it('counts what it could not fix', async () => {
    const facade = await editor()

    // A code block that never closes has no safe rewrite: reported, never guessed at.
    const outcome = facade.fixAll('doc', 'Teh manual.\n\n```\ncode\n')

    expect(outcome.applied).toHaveLength(1)
    expect(outcome.unfixable).toBeGreaterThan(0)
  })
})
