import type { FileSystemPort } from '@xmled/common'
import { CoreTokens, ServiceContainer, installProviders } from '@xmled/ioc'
import { EditorServiceProvider, EditorTokens } from '@xmled/editor'
import { LinkViewerServiceProvider } from '../provider'
import { LinkTokens } from '../tokens'

const files: Record<string, string> = {
  '/w/guide.xml': '<guide id="root"><section id="intro">Intro</section></guide>',
  '/w/notes.xml': '<notes><reference to="guide#intro" /><reference to="missing" /></notes>',
}

function memoryFiles(): FileSystemPort {
  return {
    read: async (path) => files[path] ?? '',
    write: async () => undefined,
    list: async () =>
      Object.keys(files).map((path) => ({
        path,
        name: path.split('/').pop() ?? '',
        directory: false,
      })),
    exists: async (path) => path in files,
  }
}

async function bootedContainer(): Promise<ServiceContainer> {
  const container = new ServiceContainer()
  container.value(CoreTokens.FileSystem, memoryFiles())
  await installProviders(container, [
    new EditorServiceProvider({ workspaceRoot: '/w' }),
    new LinkViewerServiceProvider(),
  ])
  await container.resolve(LinkTokens.Facade).indexWorkspace('/w')
  return container
}

describe('LinkFacade', () => {
  it('builds a graph from reference elements', async () => {
    const graph = (await bootedContainer()).resolve(LinkTokens.Facade).graph()

    expect(graph.nodes.map((node) => node.id).sort()).toEqual(['guide', 'notes'])
    expect(graph.edges).toEqual([
      { from: 'notes', to: 'guide', anchor: 'intro', broken: false },
      { from: 'notes', to: 'missing', broken: true },
    ])
  })

  it('answers backlink queries', async () => {
    const facade = (await bootedContainer()).resolve(LinkTokens.Facade)

    expect(facade.backlinksOf('guide').map((reference) => reference.from)).toEqual(['notes'])
    expect(facade.referencesOf('guide')).toEqual([])
  })

  it('feeds reference completion in the editor', async () => {
    const container = await bootedContainer()
    const source = '<notes><reference to="'

    const labels = container
      .resolve(EditorTokens.Facade)
      .complete({ documentId: 'notes', source, offset: source.length })
      .map((item) => item.label)

    expect(labels).toEqual(expect.arrayContaining(['guide', 'guide#intro', 'notes']))
  })

  it('reports broken references as editor diagnostics', async () => {
    const container = await bootedContainer()

    const found = container
      .resolve(EditorTokens.Facade)
      .diagnose('notes', files['/w/notes.xml'] ?? '')
      .filter((item) => item.source === 'link')

    expect(found.map((item) => item.code)).toEqual(['unknown-document'])
  })

  it('lays the graph out deterministically', async () => {
    const facade = (await bootedContainer()).resolve(LinkTokens.Facade)

    const first = facade.layout(800, 600)
    const second = facade.layout(800, 600)

    expect([...first.positions.entries()]).toEqual([...second.positions.entries()])
    expect(first.positions.size).toBe(2)
  })

  it('re-indexes a document after an edit', async () => {
    const container = await bootedContainer()
    const facade = container.resolve(LinkTokens.Facade)

    facade.update({ id: 'notes', path: '/w/notes.xml', title: 'notes' }, '<notes />')

    expect(facade.backlinksOf('guide')).toEqual([])
  })
})
