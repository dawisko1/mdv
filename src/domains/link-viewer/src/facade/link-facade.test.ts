import type { FileSystemPort } from '@xmled/common'
import { CoreTokens, ServiceContainer, installProviders } from '@xmled/ioc'
import { EditorServiceProvider, EditorTokens } from '@xmled/editor'
import { EventServiceProvider, EventTokens, Events } from '@xmled/events'
import { ObservabilityServiceProvider } from '@xmled/observability'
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

/** Lets a subscriber that reads storage finish before the assertion. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

async function bootedContainer(): Promise<ServiceContainer> {
  const container = new ServiceContainer()
  container.value(CoreTokens.FileSystem, memoryFiles())
  await installProviders(container, [
    new ObservabilityServiceProvider({ severity: 'error', scope: 'test' }),
    new EventServiceProvider(),
    new EditorServiceProvider({ workspaceRoot: '/w' }),
    new LinkViewerServiceProvider(),
  ])
  await container.resolve(LinkTokens.Facade).indexWorkspace('/w')
  return container
}

describe('LinkFacade', () => {
  it('builds a graph from reference elements', async () => {
    const graph = (await bootedContainer()).resolve(LinkTokens.Facade).graph()

    expect(graph.edges).toEqual([
      { from: 'notes', to: 'guide', anchor: 'intro', broken: false },
      { from: 'notes', to: 'missing', broken: true },
    ])
    expect(
      graph.nodes
        .filter((node) => !node.missing)
        .map((node) => node.id)
        .sort(),
    ).toEqual(['guide', 'notes'])
  })

  it('shows a document that is referred to but never written', async () => {
    const graph = (await bootedContainer()).resolve(LinkTokens.Facade).graph()
    const absent = graph.nodes.find((node) => node.missing)

    // Leaving it out is how a broken link survives: the graph looked complete.
    expect(absent).toMatchObject({ id: 'missing', missing: true })
  })

  it('says where a missing document would go, so it can be created in one click', async () => {
    const graph = (await bootedContainer()).resolve(LinkTokens.Facade).graph()

    expect(graph.nodes.find((node) => node.missing)?.path).toBe('/w/missing.xml')
  })

  it('weighs a node by how connected it is', async () => {
    const graph = (await bootedContainer()).resolve(LinkTokens.Facade).graph()
    const byId = new Map(graph.nodes.map((node) => [node.id, node.degree]))

    // `notes` writes both references, so it touches two edges; each target one.
    expect(byId.get('notes')).toBe(2)
    expect(byId.get('guide')).toBe(1)
    expect(byId.get('missing')).toBe(1)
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
    // Two written documents and the one they refer to but never wrote.
    expect(first.positions.size).toBe(3)
  })

  it('re-indexes a document after an edit', async () => {
    const container = await bootedContainer()
    const facade = container.resolve(LinkTokens.Facade)

    facade.update({ id: 'notes', path: '/w/notes.xml', title: 'notes' }, '<notes />')

    expect(facade.backlinksOf('guide')).toEqual([])
  })
})

describe('keeping the graph current', () => {
  it('indexes a document that appears without passing through the editor', async () => {
    const container = await bootedContainer()
    const facade = container.resolve(LinkTokens.Facade)
    files['/w/fresh.xml'] = '<fresh><reference to="guide" /></fresh>'

    container.resolve(EventTokens.Bus).publish(Events.NodeCreated, {
      node: { path: '/w/fresh.xml', name: 'fresh.xml', kind: 'file' },
    })
    await settle()

    expect(facade.backlinksOf('guide').map((reference) => reference.from)).toContain('fresh')
    delete files['/w/fresh.xml']
  })

  it('picks up a reference the moment the document holding it is saved', async () => {
    const container = await bootedContainer()
    const facade = container.resolve(LinkTokens.Facade)

    container.resolve(EventTokens.Bus).publish(Events.DocumentSaved, {
      documentId: 'guide',
      path: '/w/guide.xml',
      content: '<guide id="root"><reference to="notes" /></guide>',
    })

    expect(facade.referencesOf('guide').map((reference) => reference.to)).toEqual(['notes'])
  })

  it('drops a document that was deleted', async () => {
    const container = await bootedContainer()
    const facade = container.resolve(LinkTokens.Facade)

    container.resolve(EventTokens.Bus).publish(Events.NodeRemoved, { path: '/w/notes.xml' })

    expect(facade.documentsIndexed().map((entry) => entry.id)).toEqual(['guide'])
  })

  it('follows a document that was renamed', async () => {
    const container = await bootedContainer()
    const facade = container.resolve(LinkTokens.Facade)
    files['/w/renamed.xml'] = files['/w/notes.xml'] ?? ''

    container.resolve(EventTokens.Bus).publish(Events.NodeMoved, {
      node: { path: '/w/renamed.xml', name: 'renamed.xml', kind: 'file' },
      previousPath: '/w/notes.xml',
    })
    await settle()

    const indexed = facade.documentsIndexed().map((entry) => entry.id)
    expect(indexed).toContain('renamed')
    expect(indexed).not.toContain('notes')
    delete files['/w/renamed.xml']
  })
})
