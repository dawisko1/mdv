import { CoreTokens, ServiceContainer, installProviders } from '@xmled/ioc'
import { MemoryFileSystem } from '@xmled/fakes'
import { EditorServiceProvider, EditorTokens } from '@xmled/editor'
import type { EditorFacade } from '@xmled/editor'

async function editor(): Promise<EditorFacade> {
  const container = new ServiceContainer()
  container.value(CoreTokens.FileSystem, new MemoryFileSystem({}))
  await installProviders(container, [new EditorServiceProvider({ workspaceRoot: '/w' })])
  return container.resolve(EditorTokens.Facade)
}

describe('fixing everything that can be fixed', () => {
  it('corrects a misspelling', async () => {
    const facade = await editor()

    const outcome = facade.fixAll('doc', '<p>Read teh manual.</p>')

    expect(outcome.content).toBe('<p>Read the manual.</p>')
    expect(outcome.applied).toHaveLength(1)
  })

  it('keeps the casing of the word it replaces', async () => {
    const facade = await editor()

    const outcome = facade.fixAll('doc', '<p>Teh manual is here.</p>')

    expect(outcome.content).toBe('<p>The manual is here.</p>')
  })

  it('corrects several mistakes in one pass, latest offsets included', async () => {
    const facade = await editor()

    const outcome = facade.fixAll(
      'doc',
      '<p>Teh guide is a excellent read. i recieved it yesterday.</p>',
    )

    expect(outcome.content).toBe('<p>The guide is an excellent read. I received it yesterday.</p>')
    expect(outcome.applied).toHaveLength(4)
  })

  it('reports the fixes in document order', async () => {
    const facade = await editor()

    const outcome = facade.fixAll('doc', '<p>teh wich</p>')

    expect(outcome.applied.map((fix) => fix.original)).toEqual(['teh', 'wich'])
  })

  it('leaves a document with nothing to fix untouched', async () => {
    const facade = await editor()
    const source = '<p>The manual is correct.</p>'

    const outcome = facade.fixAll('doc', source)

    expect(outcome.content).toBe(source)
    expect(outcome.applied).toHaveLength(0)
  })

  it('counts what it could not fix', async () => {
    const facade = await editor()

    // An unclosed element is a syntax error: reported, never guessed at.
    const outcome = facade.fixAll('doc', '<p>Teh manual')

    expect(outcome.applied).toHaveLength(1)
    expect(outcome.unfixable).toBeGreaterThan(0)
  })
})
